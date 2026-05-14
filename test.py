import hashlib
import mysql.connector

# ── Exact values from your blockchain query ───────────────────
BLOCKCHAIN_HASH      = "13c3e49ba58f8a1e5112295bdde4234411811eab3c07c0e3244ca1de64f461af"
BLOCKCHAIN_TIMESTAMP = "2026-04-25T08:52:53.228497"
BLOCKCHAIN_DECISION  = "AUTO_APPROVE"

# ── Connect to MySQL ──────────────────────────────────────────
conn = mysql.connector.connect(
    host="localhost",
    user="root",
    password="shravan",       # ← your MySQL password
    database="creditai_db_new"
)
cursor = conn.cursor(dictionary=True)
cursor.execute("SELECT * FROM individual_applications WHERE id = 2")
loan = cursor.fetchone()

# ── Recompute hash from current DB data ───────────────────────
data_string = f"{loan['applicant_name']}{loan['credit_score']}{loan['final_decision']}{BLOCKCHAIN_TIMESTAMP}"
recomputed_hash = hashlib.sha256(data_string.encode()).hexdigest()

# ── Print verdict ─────────────────────────────────────────────
print()
print("=" * 65)
print("       BLOCKCHAIN TAMPER DETECTION — LOAN IND-2 (TOMMY)")
print("=" * 65)
print(f"  Applicant          : {loan['applicant_name']}")
print(f"  Decision in MySQL  : {loan['final_decision']}")
print(f"  Decision on chain  : {BLOCKCHAIN_DECISION}")
print()
print(f"  Blockchain hash    : {BLOCKCHAIN_HASH}")
print(f"  Recomputed hash    : {recomputed_hash}")
print("=" * 65)

if BLOCKCHAIN_HASH == recomputed_hash:
    print("  ✅  MATCH — Tommy's record is untampered")
else:
    print("  ❌  MISMATCH — TAMPERING DETECTED on Tommy's record")
    print("      AUTO_APPROVE was secretly changed to AUTO_REJECT")
print("=" * 65)