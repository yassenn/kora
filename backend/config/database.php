<?php
// Database configuration
define('DB_HOST', getenv('DB_HOST') ?: 'localhost');
define('DB_USER', getenv('DB_USER') ?: 'root');
define('DB_PASS', getenv('DB_PASS') ?: '');
define('DB_NAME', getenv('DB_NAME') ?: 'kickoff_db');

class Database {
    private $host = DB_HOST;
    private $user = DB_USER;
    private $pass = DB_PASS;
    private $dbname = DB_NAME;

    private $dbh;
    private $stmt;
    private $error;

    // One connection per request, shared by every model, so a transaction opened in one model
    // covers queries made through another (e.g. joining a game also authorises the payment).
    private static $shared = null;
    private static $txDepth = 0;
    private static $isSqlite = false;

    public function __construct() {
        if (self::$shared === null) {
            // DB_DSN lets the test-suite point at SQLite; production uses MySQL settings.
            $dsn = getenv('DB_DSN') ?: 'mysql:host=' . $this->host . ';dbname=' . $this->dbname . ';charset=utf8mb4';
            self::$isSqlite = strpos($dsn, 'sqlite:') === 0;
            try {
                self::$shared = self::$isSqlite
                    ? new PDO($dsn, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION])
                    : new PDO($dsn, $this->user, $this->pass, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
                if (self::$isSqlite) {
                    self::$shared->exec('PRAGMA busy_timeout = 5000');
                    self::$shared->sqliteCreateFunction('GREATEST', 'max');
                    self::$shared->sqliteCreateFunction('LEAST', 'min');
                }
            } catch (PDOException $e) {
                // Never print DB details to the client; handleException() returns a generic 500.
                $this->error = $e->getMessage();
                throw new RuntimeException('Database connection failed: ' . $this->error);
            }
        }
        $this->dbh = self::$shared;
    }

    public static function isSqlite() { return self::$isSqlite; }

    /** Test-suite only: MySQL syntax the app uses, rewritten for SQLite. */
    private function portable($sql) {
        if (!self::$isSqlite) return $sql;
        $sql = preg_replace('/\s+FOR UPDATE/i', '', $sql);
        $sql = preg_replace('/DATE_ADD\(([^,]+),\s*INTERVAL\s+(-?[\w.:]+)\s+(MINUTE|HOUR|DAY)\)/i', "datetime($1, '+' || ($2) || ' $3S')", $sql);
        $sql = preg_replace('/DATE_SUB\(([^,]+),\s*INTERVAL\s+(-?[\w.:]+)\s+(MINUTE|HOUR|DAY)\)/i', "datetime($1, '-' || ($2) || ' $3S')", $sql);
        $sql = str_ireplace(['NOW()', 'INSERT IGNORE'], ["datetime('now','localtime')", 'INSERT OR IGNORE'], $sql);
        return $sql;
    }

    // Prepare statement with query
    public function query($sql) {
        $this->stmt = $this->dbh->prepare($this->portable($sql));
    }

    // Bind values
    public function bind($param, $value, $type = null) {
        if (is_null($type)) {
            switch (true) {
                case is_int($value):
                    $type = PDO::PARAM_INT;
                    break;
                case is_bool($value):
                    $type = PDO::PARAM_BOOL;
                    break;
                case is_null($value):
                    $type = PDO::PARAM_NULL;
                    break;
                default:
                    $type = PDO::PARAM_STR;
            }
        }
        $this->stmt->bindValue($param, $value, $type);
    }

    // Execute the prepared statement
    public function execute() {
        return $this->stmt->execute();
    }

    // Get result set as array of objects
    public function resultSet() {
        $this->execute();
        return $this->stmt->fetchAll(PDO::FETCH_OBJ);
    }

    // Get single record as object
    public function single() {
        $this->execute();
        $row = $this->stmt->fetch(PDO::FETCH_OBJ);
        $this->stmt->closeCursor(); // release the result set so other queries/transactions aren't blocked
        return $row;
    }

    // Get row count
    public function rowCount() {
        return $this->stmt->rowCount();
    }

    // Transactions (used to make "check then book" atomic)
    // Nested calls join the outer transaction; only the outermost commit/rollback hits the DB.
    public function beginTransaction() {
        if (self::$txDepth++ === 0) $this->dbh->beginTransaction();
        return true;
    }
    public function commit() {
        if (self::$txDepth > 0 && --self::$txDepth === 0) $this->dbh->commit();
        return true;
    }
    public function rollBack() {
        self::$txDepth = 0;
        if ($this->dbh->inTransaction()) $this->dbh->rollBack();
    }

    // Get last inserted ID
    public function lastInsertId() {
        return $this->dbh->lastInsertId();
    }
}
?>