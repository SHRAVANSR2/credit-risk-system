package main

import (
	"encoding/json"
	"fmt"

	"github.com/hyperledger/fabric-contract-api-go/contractapi"
)

type SmartContract struct {
	contractapi.Contract
}

type LoanRecord struct {
	LoanID    string  `json:"loan_id"`
	DataHash  string  `json:"data_hash"`
	Score     float64 `json:"score"`
	Decision  string  `json:"decision"`
	Timestamp string  `json:"timestamp"`
	CreatedBy string  `json:"created_by"`
}

// StoreLoanDecision — called when a new loan decision is made
func (s *SmartContract) StoreLoanDecision(
	ctx contractapi.TransactionContextInterface,
	loanID string,
	dataHash string,
	score float64,
	decision string,
	createdBy string,
	timestamp string,
) error {
	record := LoanRecord{
		LoanID:    loanID,
		DataHash:  dataHash,
		Score:     score,
		Decision:  decision,
		Timestamp: timestamp,
		CreatedBy: createdBy,
	}
	recordJSON, err := json.Marshal(record)
	if err != nil {
		return err
	}
	return ctx.GetStub().PutState(loanID, recordJSON)
}

// UpdateLoanDecision — called when an officer overrides a decision
func (s *SmartContract) UpdateLoanDecision(
	ctx contractapi.TransactionContextInterface,
	loanID string,
	dataHash string,
	score float64,
	decision string,
	createdBy string,
	timestamp string,
) error {
	record := LoanRecord{
		LoanID:    loanID,
		DataHash:  dataHash,
		Score:     score,
		Decision:  decision,
		Timestamp: timestamp,
		CreatedBy: createdBy,
	}
	recordJSON, err := json.Marshal(record)
	if err != nil {
		return err
	}
	return ctx.GetStub().PutState(loanID, recordJSON)
}

// GetLoanRecord — query a single loan record
func (s *SmartContract) GetLoanRecord(
	ctx contractapi.TransactionContextInterface,
	loanID string,
) (*LoanRecord, error) {
	recordJSON, err := ctx.GetStub().GetState(loanID)
	if err != nil {
		return nil, fmt.Errorf("failed to read world state: %v", err)
	}
	if recordJSON == nil {
		return nil, fmt.Errorf("loan record %s does not exist", loanID)
	}
	var record LoanRecord
	err = json.Unmarshal(recordJSON, &record)
	if err != nil {
		return nil, err
	}
	return &record, nil
}

// GetLoanHistory — full immutable audit trail for a loan
func (s *SmartContract) GetLoanHistory(
	ctx contractapi.TransactionContextInterface,
	loanID string,
) ([]LoanRecord, error) {
	historyIterator, err := ctx.GetStub().GetHistoryForKey(loanID)
	if err != nil {
		return nil, err
	}
	defer historyIterator.Close()

	var history []LoanRecord
	for historyIterator.HasNext() {
		modification, err := historyIterator.Next()
		if err != nil {
			return nil, err
		}
		var record LoanRecord
		if err := json.Unmarshal(modification.Value, &record); err == nil {
			history = append(history, record)
		}
	}
	return history, nil
}

func main() {
	chaincode, err := contractapi.NewChaincode(&SmartContract{})
	if err != nil {
		fmt.Printf("Error creating creditai chaincode: %v\n", err)
		return
	}
	if err := chaincode.Start(); err != nil {
		fmt.Printf("Error starting creditai chaincode: %v\n", err)
	}
}