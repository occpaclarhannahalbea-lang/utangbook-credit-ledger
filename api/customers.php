<?php
// /api/customers.php
//   GET [?id=]                   owner: all customers | customer: only their own (?id= adds the full ledger)
//   POST / PUT ?id= / DELETE ?id=   owner only
declare(strict_types=1);

require __DIR__ . '/_rules.php';

$user = require_auth();
$id = id_param();

switch ($_SERVER['REQUEST_METHOD']) {
    case 'GET':
        $own = scope_customer_id($user);
        if ($own !== null && $id > 0 && $id !== $own) {
            json_out(['error' => 'Forbidden: you can only view your own account.'], 403);
        }
        if ($id > 0) json_out(['data' => get_customer_view($id, true)]);

        $sql = customer_select();
        $params = [];
        if ($own !== null) {
            $sql .= ' WHERE c.id = ?';
            $params[] = $own;
        }
        $stmt = db()->prepare($sql . ' ORDER BY c.name ASC');
        $stmt->execute($params);
        json_out(['data' => array_map('shape_customer', $stmt->fetchAll())]);

    case 'POST':
        require_role('owner');
        $in = json_in();
        $name    = text_field($in['name'] ?? null, 'name', 100);
        $phone   = optional_text($in['phone'] ?? null, 'phone', 30);
        $address = optional_text($in['address'] ?? null, 'address', 255);
        $limit   = money_field($in['credit_limit'] ?? null, 'credit_limit', true);
        db()->prepare('INSERT INTO customers (name, phone, address, credit_limit) VALUES (?, ?, ?, ?)')
            ->execute([$name, $phone, $address, $limit]);
        json_out(['message' => 'Customer added.', 'data' => get_customer_view((int) db()->lastInsertId())], 201);

    case 'PUT':
        require_role('owner');
        if ($id <= 0) json_out(['error' => 'Missing id.'], 400);
        $existing = get_customer_or_404($id);
        $in = json_in();
        $name    = array_key_exists('name', $in) ? text_field($in['name'], 'name', 100) : $existing['name'];
        $phone   = array_key_exists('phone', $in) ? optional_text($in['phone'], 'phone', 30) : $existing['phone'];
        $address = array_key_exists('address', $in) ? optional_text($in['address'], 'address', 255) : $existing['address'];
        $limit   = array_key_exists('credit_limit', $in) ? money_field($in['credit_limit'], 'credit_limit', true) : $existing['credit_limit'];
        db()->prepare('UPDATE customers SET name = ?, phone = ?, address = ?, credit_limit = ? WHERE id = ?')
            ->execute([$name, $phone, $address, $limit, $id]);
        json_out(['message' => 'Customer updated.', 'data' => get_customer_view($id)]);

    case 'DELETE':
        require_role('owner');
        if ($id <= 0) json_out(['error' => 'Missing id.'], 400);
        get_customer_or_404($id);
        // Deleting a customer also deletes their payments, credits and login accounts (all or nothing).
        $pdo = db();
        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM payments WHERE customer_id = ?')->execute([$id]);
            $pdo->prepare('DELETE FROM credits WHERE customer_id = ?')->execute([$id]);
            $pdo->prepare('DELETE FROM users WHERE customer_id = ?')->execute([$id]);
            $pdo->prepare('DELETE FROM customers WHERE id = ?')->execute([$id]);
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        json_out(['message' => 'Customer deleted.']);

    default:
        json_out(['error' => 'Method not allowed.'], 405);
}
