"""
Deploy CreditRisk.sol to Ganache.
Run: python deploy.py
Then copy the printed CONTRACT_ADDRESS into backend/.env
"""
import json
from web3 import Web3
from solcx import compile_standard, install_solc

install_solc("0.8.20")

with open("CreditRisk.sol", "r") as f:
    source = f.read()

compiled = compile_standard({
    "language": "Solidity",
    "sources": {"CreditRisk.sol": {"content": source}},
    "settings": {
        "outputSelection": {
            "*": {"*": ["abi", "evm.bytecode"]}
        }
    }
}, solc_version="0.8.20")

abi      = compiled["contracts"]["CreditRisk.sol"]["CreditRisk"]["abi"]
bytecode = compiled["contracts"]["CreditRisk.sol"]["CreditRisk"]["evm"]["bytecode"]["object"]

w3 = Web3(Web3.HTTPProvider("http://localhost:8545"))
assert w3.is_connected(), "Cannot connect to Ganache"

account = w3.eth.accounts[0]
Contract = w3.eth.contract(abi=abi, bytecode=bytecode)
tx_hash  = Contract.constructor().transact({"from": account})
receipt  = w3.eth.wait_for_transaction_receipt(tx_hash)

print(f"\n✅ Contract deployed!")
print(f"   Address:  {receipt.contractAddress}")
print(f"   Tx Hash:  {tx_hash.hex()}")
print(f"\nAdd to backend/.env:")
print(f"   CONTRACT_ADDRESS={receipt.contractAddress}")

# Save ABI for reference
with open("contract_abi.json", "w") as f:
    json.dump(abi, f, indent=2)
print("\n📄 ABI saved to contract_abi.json")
