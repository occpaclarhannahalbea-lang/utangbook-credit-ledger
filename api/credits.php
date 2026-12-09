<?php
// /api/credits.php
//   GET [?id=] [?customer_id=]   owner: all | customer: own entries only
//   POST                         owner only: record new credit (utang), blocked past the credit limit
declare(strict_types=1);

require __DIR__ . '/_rules.php';

$user = require_auth();
$id = id_param();

switch ($_SERVER['REQUEST_METHOD']) {
    case 'GET':
        $sql = 'SELECT cr.id, cr.customer_id, c.name AS customer_name, cr.items_description, cr.amount, cr.due_date, cr.created_at
                FROM credits cr JOIN customers c ON c.id = cr.customer_id WHERE 1 = 1';
        $params = [];
        $own = scope_customer_id($user);
        if ($own !== null) {
            $sql .= ' AND cr.customer_id = ?';
            $params[] = $own;
        }
        if (isset($_GET['customer_id'])) {
            $sql .= ' AND cr.customer_id = ?';
            $params[] = (int) $_GET['customer_id'];
        }
        if ($id > 0) {
            $sql .= ' AND cr.id = ?';
            $params[] = $id;
        }
        $stmt = db()->prepare($sql . ' ORDER BY cr.id DESC');
        $stmt->execute($params);
        $rows = array_map(fn($r) => ['amount' => (float) $r['amount'], 'customer_id' => (int) $r['customer_id'], 'id' => (int) $r['id'], 'due_date' => credit_due($r['due_date'], $r['created_at'])] + $r, $stmt->fetchAll());
        if ($id > 0) {
            if (!$rows) json_out(['error' => 'Credit entry not found.'], 404);
            json_out(['data' => $rows[0]]);
        }
        json_out(['data' => $rows]);

    case 'POST':
        require_role('owner');
        $in = json_in();
        $customerId = isset($in['customer_id']) ? (int) $in['customer_id'] : 0;
        if ($customerId <= 0) json_out(['error' => 'Valid customer_id is required.'], 422);
        $items  = text_field($in['items_description'] ?? null, 'items_description', 255);
        $amount = money_field($in['amount'] ?? null, 'amount');
        // Pay-by date: optional, defaults to 30 days from today, never in the past.
        $due = (isset($in['due_date']) && $in['due_date'] !== '')
            ? date_field($in['due_date'], 'due_date')
            : date('Y-m-d', strtotime('+' . OVERDUE_DAYS . ' days'));
        if ($due < date('Y-m-d')) json_out(['error' => 'due_date cannot be in the past.'], 422);

        $pdo = db();
        $pdo->beginTransaction();
        $customer = get_customer_or_404($customerId, true);   // lock the customer so two entries can't both slip under the limit
        assert_within_credit_limit($customer, $amount);        // KEY RULE (409)
        $pdo->prepare('INSERT INTO credits (customer_id, items_description, amount, due_date) VALUES (?, ?, ?, ?)')
            ->execute([$customerId, $items, $amount, $due]);
        $newId = (int) $pdo->lastInsertId();
        $pdo->commit();
        json_out(['message' => 'Credit recorded.', 'data' => ['id' => $newId], 'customer' => get_customer_view($customerId)], 201);

    default:
        json_out(['error' => 'Method not allowed.'], 405);
}
