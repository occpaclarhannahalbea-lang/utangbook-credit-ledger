<?php
// /api/users.php   owner only.  GET [?id=] / POST / PUT ?id= / DELETE ?id=
declare(strict_types=1);

require __DIR__ . '/_rules.php';

$owner = require_role('owner');
$id = id_param();
$roles = ['owner', 'customer'];

const USER_SELECT = 'SELECT u.id, u.username, u.role, u.customer_id, c.name AS customer_name, u.created_at
                     FROM users u LEFT JOIN customers c ON c.id = u.customer_id';

function get_user_or_404(int $id): array
{
    $stmt = db()->prepare(USER_SELECT . ' WHERE u.id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) json_out(['error' => 'User not found.'], 404);
    return $row;
}

function password_field($value): string
{
    if (!is_string($value) || strlen($value) < 8) json_out(['error' => 'password must be at least 8 characters.'], 422);
    return password_hash($value, PASSWORD_DEFAULT);
}

// An owner login points at no customer. A customer login may be linked to a real customer, or left unlinked (null).
function customer_link(string $role, $value): ?int
{
    if ($role !== 'customer') return null;
    if ($value === null || $value === '') return null;
    $cid = is_numeric($value) ? (int) $value : 0;
    if ($cid <= 0) json_out(['error' => 'customer_id must be a valid customer.'], 422);
    get_customer_or_404($cid);
    return $cid;
}

switch ($_SERVER['REQUEST_METHOD']) {
    case 'GET':
        if ($id > 0) json_out(['data' => get_user_or_404($id)]);
        json_out(['data' => db()->query(USER_SELECT . ' ORDER BY u.id ASC')->fetchAll()]);

    case 'POST':
        $in = json_in();
        $username = text_field($in['username'] ?? null, 'username', 60);
        $hash = password_field($in['password'] ?? null);
        $role = enum_field($in['role'] ?? 'customer', 'role', $roles);
        $customerId = customer_link($role, $in['customer_id'] ?? null);
        try {
            db()->prepare('INSERT INTO users (username, password_hash, role, customer_id) VALUES (?, ?, ?, ?)')
                ->execute([$username, $hash, $role, $customerId]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') json_out(['error' => 'Rule violation (409): username already taken.'], 409);
            throw $e;
        }
        json_out(['message' => 'User created.', 'data' => get_user_or_404((int) db()->lastInsertId())], 201);

    case 'PUT':
        if ($id <= 0) json_out(['error' => 'Missing id.'], 400);
        $existing = get_user_or_404($id);
        $in = json_in();
        $role = array_key_exists('role', $in) ? enum_field($in['role'], 'role', $roles) : $existing['role'];
        if ($id === $owner['id'] && $role !== 'owner') {
            json_out(['error' => 'Rule violation (409): You cannot remove your own owner role.'], 409);
        }
        // Accepting a pending sign-up: create a new customer and link it in one transaction.
        if (isset($in['new_customer']) && is_array($in['new_customer'])) {
            if ($role !== 'customer') json_out(['error' => 'Only a customer login can get a new customer.'], 422);
            $name  = text_field($in['new_customer']['name'] ?? null, 'name', 100);
            $limit = money_field($in['new_customer']['credit_limit'] ?? 0, 'credit_limit', true);
            $pdo = db();
            $pdo->beginTransaction();
            try {
                $pdo->prepare('INSERT INTO customers (name, credit_limit) VALUES (?, ?)')->execute([$name, $limit]);
                $newId = (int) $pdo->lastInsertId();
                $pdo->prepare('UPDATE users SET role = ?, customer_id = ? WHERE id = ?')->execute([$role, $newId, $id]);
                $pdo->commit();
            } catch (Throwable $e) {
                $pdo->rollBack();
                throw $e;
            }
            json_out(['message' => 'Account accepted. Customer created and linked.', 'data' => get_user_or_404($id)]);
        }
        $customerId = customer_link($role, array_key_exists('customer_id', $in) ? $in['customer_id'] : $existing['customer_id']);
        db()->prepare('UPDATE users SET role = ?, customer_id = ? WHERE id = ?')->execute([$role, $customerId, $id]);
        if (array_key_exists('password', $in)) {
            db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([password_field($in['password']), $id]);
        }
        json_out(['message' => 'User updated.', 'data' => get_user_or_404($id)]);

    case 'DELETE':
        if ($id <= 0) json_out(['error' => 'Missing id.'], 400);
        get_user_or_404($id);
        if ($id === $owner['id']) json_out(['error' => 'Rule violation (409): You cannot delete your own account.'], 409);
        db()->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
        json_out(['message' => 'User deleted.']);

    default:
        json_out(['error' => 'Method not allowed.'], 405);
}
