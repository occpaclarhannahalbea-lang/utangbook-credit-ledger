<?php
// /api/payments.php
//   GET [?id=] [?customer_id=]   owner: all | customer: own payments only
//   POST                         owner only: record a payment
declare(strict_types=1);

require __DIR__ . '/_rules.php';

$user = require_auth();
$id = id_param();

switch ($_SERVER['REQUEST_METHOD']) {
    case 'GET':
        $sql = 'SELECT p.id, p.customer_id, c.name AS customer_name, p.amount_paid, p.payment_date, p.created_at
                FROM payments p JOIN customers c ON c.id = p.customer_id WHERE 1 = 1';
        $params = [];
        $own = scope_customer_id($user);
        if ($own !== null) {
            $sql .= ' AND p.customer_id = ?';
            $params[] = $own;
        }
        if (isset($_GET['customer_id'])) {
            $sql .= ' AND p.customer_id = ?';
            $params[] = (int) $_GET['customer_id'];
        }
        if ($id > 0) {
            $sql .= ' AND p.id = ?';
            $params[] = $id;
        }
        $stmt = db()->prepare($sql . ' ORDER BY p.id DESC');
        $stmt->execute($params);
        $rows = array_map(fn($r) => ['amount_paid' => (float) $r['amount_paid'], 'customer_id' => (int) $r['customer_id'], 'id' => (int) $r['id']] + $r, $stmt->fetchAll());
        if ($id > 0) {
            if (!$rows) json_out(['error' => 'Payment not found.'], 404);
            json_out(['data' => $rows[0]]);
        }
        json_out(['data' => $rows]);

    case 'POST':
        require_role('owner');
        $in = json_in();
        $customerId = isset($in['customer_id']) ? (int) $in['customer_id'] : 0;
        if ($customerId <= 0) json_out(['error' => 'Valid customer_id is required.'], 422);
        $amount = money_field($in['amount_paid'] ?? null, 'amount_paid');
        $date   = date_field($in['payment_date'] ?? date('Y-m-d'), 'payment_date');
        if ($date > date('Y-m-d')) json_out(['error' => 'payment_date cannot be in the future.'], 422);

        get_customer_or_404($customerId);
        db()->prepare('INSERT INTO payments (customer_id, amount_paid, payment_date) VALUES (?, ?, ?)')
            ->execute([$customerId, $amount, $date]);
        json_out(['message' => 'Payment recorded.', 'data' => ['id' => (int) db()->lastInsertId()], 'customer' => get_customer_view($customerId)], 201);

    default:
        json_out(['error' => 'Method not allowed.'], 405);
}
