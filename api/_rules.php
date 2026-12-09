<?php
// Helper: validation + business rules shared by the endpoints.
declare(strict_types=1);

require_once __DIR__ . '/_auth.php';

const OVERDUE_DAYS = 30;   // default pay-by period when an owner doesn't pick a due date

function text_field($value, string $name, int $max = 255): string
{
    $text = is_string($value) ? trim($value) : '';
    if ($text === '') json_out(['error' => "$name is required."], 422);
    if (mb_strlen($text) > $max) json_out(['error' => "$name must not exceed $max characters."], 422);
    return $text;
}

function optional_text($value, string $name, int $max): ?string
{
    if ($value === null || (is_string($value) && trim($value) === '')) return null;
    return text_field($value, $name, $max);
}

function date_field($value, string $name): string
{
    $s = is_string($value) ? trim($value) : '';
    $d = DateTime::createFromFormat('Y-m-d', $s);
    if (!$d || $d->format('Y-m-d') !== $s) json_out(['error' => "$name must be a real date in YYYY-MM-DD format."], 422);
    return $s;
}

function enum_field($value, string $name, array $allowed): string
{
    if (!is_string($value) || !in_array($value, $allowed, true)) {
        json_out(['error' => "$name must be one of: " . implode(', ', $allowed) . '.'], 422);
    }
    return $value;
}

// A peso amount with at most 2 decimals. $allowZero is true only for credit_limit.
function money_field($value, string $name, bool $allowZero = false): float
{
    if (is_string($value)) $value = trim($value);
    if (!is_numeric($value)) json_out(['error' => "$name must be a number."], 422);
    $n = round((float) $value, 2);
    if ($n < 0 || (!$allowZero && $n == 0.0)) {
        json_out(['error' => "$name must be " . ($allowZero ? '0 or more.' : 'greater than 0.')], 422);
    }
    if ($n > 99999999.99) json_out(['error' => "$name is too large."], 422);
    return $n;
}

function id_param(): int
{
    return isset($_GET['id']) ? (int) $_GET['id'] : 0;
}

function peso(float $n): string
{
    return '₱' . number_format($n, 2);
}

// Customers only ever see their own ledger. Returns their customer id, or null for owners (= no filter).
function scope_customer_id(array $user): ?int
{
    if ($user['role'] !== 'customer') return null;
    if ($user['customer_id'] === null) json_out(['error' => 'This account is not linked to a customer.'], 403);
    return $user['customer_id'];
}

function get_customer_or_404(int $id, bool $lock = false): array
{
    $stmt = db()->prepare('SELECT * FROM customers WHERE id = ?' . ($lock ? ' FOR UPDATE' : ''));
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) json_out(['error' => 'Customer not found.'], 404);
    return $row;
}

// Running balance = everything charged to the customer minus everything they paid.
function customer_balance(int $customerId): float
{
    $stmt = db()->prepare('SELECT (SELECT COALESCE(SUM(amount), 0) FROM credits WHERE customer_id = ?)
                                - (SELECT COALESCE(SUM(amount_paid), 0) FROM payments WHERE customer_id = ?)');
    $stmt->execute([$customerId, $customerId]);
    return round((float) $stmt->fetchColumn(), 2);
}

// KEY RULE: a new credit may not push the balance past the customer's credit limit.
// Call this inside a transaction, on a customer row loaded with FOR UPDATE.
function assert_within_credit_limit(array $customer, float $amount): void
{
    $balance = customer_balance((int) $customer['id']);
    $limit = round((float) $customer['credit_limit'], 2);
    $after = round($balance + $amount, 2);
    if ($after > $limit) {
        db()->rollBack();
        json_out([
            'error' => sprintf('Rule violation (409): Credit limit exceeded. Balance %s + new credit %s = %s, which is over the limit of %s.',
                               peso($balance), peso($amount), peso($after), peso($limit)),
            'customer_id'     => (int) $customer['id'],
            'current_balance' => $balance,
            'credit_limit'    => $limit,
            'new_balance'     => $after,
        ], 409);
    }
}

function customer_select(): string
{
    return 'SELECT c.id, c.name, c.phone, c.address, c.credit_limit, c.created_at,
                   COALESCE((SELECT SUM(amount) FROM credits WHERE customer_id = c.id), 0) AS total_credit,
                   COALESCE((SELECT SUM(amount_paid) FROM payments WHERE customer_id = c.id), 0) AS total_paid,
                   (SELECT MIN(DATE(created_at)) FROM credits WHERE customer_id = c.id) AS first_credit,
                   (SELECT MAX(payment_date) FROM payments WHERE customer_id = c.id) AS last_payment
            FROM customers c';
}

// A credit's pay-by date. Older entries without one fall back to 30 days after they were recorded.
function credit_due(?string $due, string $createdAt): string
{
    return $due ?: date('Y-m-d', strtotime($createdAt . ' +' . OVERDUE_DAYS . ' days'));
}

// OVERDUE RULE: payments are applied to the oldest utang first. A credit is overdue when part of it is
// still unpaid after its due date has passed. $credits = [['amount' => float, 'due' => 'Y-m-d'], ...] oldest first.
function credits_overdue(array $credits, float $totalPaid, string $today): bool
{
    $left = $totalPaid;
    foreach ($credits as $c) {
        $applied = min($left, (float) $c['amount']);
        $left = round($left - $applied, 2);
        $unpaid = round((float) $c['amount'] - $applied, 2);
        if ($unpaid > 0 && $c['due'] < $today) return true;
    }
    return false;
}

function has_overdue_credit(int $customerId, float $totalPaid): bool
{
    $stmt = db()->prepare('SELECT amount, due_date, created_at FROM credits WHERE customer_id = ? ORDER BY created_at ASC, id ASC');
    $stmt->execute([$customerId]);
    $credits = array_map(fn($r) => ['amount' => (float) $r['amount'], 'due' => credit_due($r['due_date'], $r['created_at'])], $stmt->fetchAll());
    return credits_overdue($credits, $totalPaid, date('Y-m-d'));
}

// Turns a customer_select() row into the JSON we send: numbers as numbers, plus balance and status flags.
function shape_customer(array $r): array
{
    $credit  = round((float) $r['total_credit'], 2);
    $paid    = round((float) $r['total_paid'], 2);
    $limit   = round((float) $r['credit_limit'], 2);
    $balance = round($credit - $paid, 2);
    return [
        'id'               => (int) $r['id'],
        'name'             => $r['name'],
        'phone'            => $r['phone'],
        'address'          => $r['address'],
        'credit_limit'     => $limit,
        'total_credit'     => $credit,
        'total_paid'       => $paid,
        'balance'          => $balance,
        'available_credit' => max(0, round($limit - $balance, 2)),
        'over_limit'       => $balance > $limit,
        'overdue'          => $balance > 0 && has_overdue_credit((int) $r['id'], $paid),
        'created_at'       => $r['created_at'],
    ];
}

function get_customer_view(int $id, bool $withLedger = false): array
{
    $stmt = db()->prepare(customer_select() . ' WHERE c.id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) json_out(['error' => 'Customer not found.'], 404);
    $view = shape_customer($row);
    if ($withLedger) $view['transactions'] = ledger_for($id);
    return $view;
}

// Every credit and payment of one customer, oldest first, each with the running balance after it.
function ledger_for(int $customerId): array
{
    $stmt = db()->prepare(
        "SELECT 'credit' AS type, id, items_description AS description, amount, DATE(created_at) AS entry_date, created_at, due_date
         FROM credits WHERE customer_id = ?
         UNION ALL
         SELECT 'payment', id, 'Payment', amount_paid, payment_date, created_at, NULL
         FROM payments WHERE customer_id = ?
         ORDER BY entry_date ASC, created_at ASC, type ASC, id ASC"
    );
    $stmt->execute([$customerId, $customerId]);
    $balance = 0.0;
    $rows = [];
    foreach ($stmt->fetchAll() as $t) {
        $amount = round((float) $t['amount'], 2);
        $balance = round($balance + ($t['type'] === 'credit' ? $amount : -$amount), 2);
        $rows[] = [
            'type'            => $t['type'],
            'id'              => (int) $t['id'],
            'description'     => $t['description'],
            'amount'          => $amount,
            'date'            => $t['entry_date'],
            'due_date'        => $t['type'] === 'credit' ? credit_due($t['due_date'], $t['created_at']) : null,
            'running_balance' => $balance,
        ];
    }
    return $rows;
}
