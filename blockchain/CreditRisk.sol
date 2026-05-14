// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

/**
 * CreditRisk Smart Contract
 * Stores SHA-256 hashes of loan decisions on Ganache private chain.
 * Raw financial data is NEVER stored here — only the hash, score, and decision.
 */
contract CreditRisk {
    struct LoanRecord {
        uint256 loanId;
        string  dataHash;    // SHA-256(name + score + decision + timestamp)
        uint256 score;       // credit_score * 100 (integer, e.g. 753 = 7.53)
        string  decision;    // "AUTO_APPROVE" | "APPROVED" | "AUTO_REJECT" | "REJECTED"
        uint256 timestamp;
        address recordedBy;
    }

    mapping(uint256 => LoanRecord) public records;
    uint256[] public loanIds;
    address public owner;

    event LoanStored(uint256 indexed loanId, string decision, uint256 timestamp);

    modifier onlyOwner() {
        require(msg.sender == owner, "Not authorized");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    function storeLoan(
        uint256 loanId,
        string memory dataHash,
        uint256 score,
        string memory decision
    ) public {
        records[loanId] = LoanRecord({
            loanId:     loanId,
            dataHash:   dataHash,
            score:      score,
            decision:   decision,
            timestamp:  block.timestamp,
            recordedBy: msg.sender
        });
        loanIds.push(loanId);
        emit LoanStored(loanId, decision, block.timestamp);
    }

    function getLoan(uint256 loanId) public view returns (LoanRecord memory) {
        return records[loanId];
    }

    function totalRecords() public view returns (uint256) {
        return loanIds.length;
    }
}
