<?php
// /api/register.php   POST {username, password}   public sign-up.
// Always creates a CUSTOMER login with no linked customer yet; the store owner links it in Accounts.
declare(strict_types=1);

require __DIR__ . '/_rules.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(['error' => 'Method not allowed.'], 405);

$in = json_in();
$username = text_field($in['username'] ?? null, 'username', 60);
if (mb_strlen($username) < 3 || !preg_match('/^[A-Za-z0-9._-]+$/', $username)) {
    json_out(['error' => 'username must be 3 or more letters, numbers, dots, dashes or underscores.'], 422);
}
$password = $in['password'] ?? null;
if (!is_string($password) || strlen($password) < 8) json_out(['error' => 'password must be at least 8 characters.'], 422);

try {
    // The role is fixed here on purpose: nobody can sign themselves up as an owner.
    db()->prepare("INSERT INTO users (username, password_hash, role, customer_id) VALUES (?, ?, 'customer', NULL)")
        ->execute([$username, password_hash($password, PASSWORD_DEFAULT)]);
} catch (PDOException $e) {
    if ($e->getCode() === '23000') json_out(['error' => 'Rule violation (409): username already taken.'], 409);
    throw $e;
}
json_out(['message' => 'Account created.'], 201);
