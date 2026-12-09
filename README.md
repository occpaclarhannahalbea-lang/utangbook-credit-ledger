```
## My system: UtangBook: Sari-sari Store Credit Ledger

**Developer:** Hannah Albea Paclar (BSIT-3D)

### The problem in my own words
Sari-sari store owners in Barangay Pundok currently struggle with fragile paper notebooks to track customer credit (utang), which leads to torn pages, manual calculation errors, and frequent disputes over balances. UtangBook replaces this manual system with a secure digital ledger that automatically computes running balances, enforces credit limits, and provides both the owner and customers with transparent, real-time transaction histories.

### Roles
| Role | What they can do |
| --- | --- |
| Store Owner | Full CRUD on customers, record new credit (utang) and payment entries, monitor overdue or over-limit accounts, and manage overall ledger data. |
| Customer | Log in securely to view their own running balance and complete transaction history in read-only mode; cannot modify or add records. |

### Resources (my database tables)
| Resource | Fields |
| --- | --- |
| users | id, username, password_hash, role (owner or customer), customer_id (foreign key, nullable), created_at |
| customers | id,name, phone, address, credit_limit, created_at |
| credits | id, customer_id, items_description, amount, created_at |
| payments | id, customer_id, amount_paid, payment_date, created_at |
### Key feature
1 to 2 sentences: The system computes real-time running balances per customer and strictly blocks any new credit entry that pushes their total balance past their credit limit. This enforcement is handled on the PHP backend to guarantee data security and prevent frontend tampering.

### Rules (who can do what)
- <Only authenticated store owners can add customers, update credit limits, and record new credit or payment transactions.>
- <Customers can log in using hashed passwords to view only their individual balances and transaction history in read-only mode.>
- <The PHP API automatically rejects any new credit transaction if the customer's current balance plus the new amount exceeds their assigned credit limit.>
```
