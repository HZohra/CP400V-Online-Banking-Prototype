-- Online Banking Prototype
-- Banking schema (Backend and Database Development)
-- Runs after 00-users.sql (users table) and before zz-app-role.sh (grants).

CREATE TABLE IF NOT EXISTS accounts (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id      INTEGER NOT NULL REFERENCES users(id),
    account_type VARCHAR(10) NOT NULL CHECK (account_type IN ('chequing', 'savings')),
    balance      NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    currency     CHAR(3) NOT NULL DEFAULT 'CAD' CHECK (currency = 'CAD'),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, account_type)
);

CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts (user_id);

CREATE TABLE IF NOT EXISTS transactions (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id         INTEGER NOT NULL REFERENCES accounts(id),
    type               VARCHAR(12) NOT NULL
                       CHECK (type IN ('deposit', 'withdrawal', 'transfer_in', 'transfer_out')),
    amount             NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    balance_after      NUMERIC(14,2) NOT NULL CHECK (balance_after >= 0),
    related_account_id INTEGER REFERENCES accounts(id),
    transfer_id        UUID,
    description        VARCHAR(255),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Transfers must identify the other account and share a transfer id
    CHECK (
        (type IN ('transfer_in', 'transfer_out') AND related_account_id IS NOT NULL AND transfer_id IS NOT NULL)
        OR
        (type IN ('deposit', 'withdrawal') AND related_account_id IS NULL AND transfer_id IS NULL)
    ),
    CHECK (related_account_id IS NULL OR related_account_id <> account_id)
);

CREATE INDEX IF NOT EXISTS idx_transactions_account_created
    ON transactions (account_id, created_at DESC, id DESC);

-- The transaction ledger is append-only: rows can never be edited or removed
CREATE OR REPLACE FUNCTION prevent_transaction_changes() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'transactions are append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS transactions_append_only ON transactions;
CREATE TRIGGER transactions_append_only
    BEFORE UPDATE OR DELETE ON transactions
    FOR EACH ROW EXECUTE FUNCTION prevent_transaction_changes();

-- Every new user gets a chequing account automatically (no extra signup step)
CREATE OR REPLACE FUNCTION create_default_account() RETURNS trigger AS $$
BEGIN
    INSERT INTO accounts (user_id, account_type) VALUES (NEW.id, 'chequing');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_create_default_account ON users;
CREATE TRIGGER users_create_default_account
    AFTER INSERT ON users
    FOR EACH ROW EXECUTE FUNCTION create_default_account();
