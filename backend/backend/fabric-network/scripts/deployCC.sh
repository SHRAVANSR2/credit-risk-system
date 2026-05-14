#!/bin/bash
set -e

export FABRIC_CFG_PATH=/etc/hyperledger/fabric

CHANNEL_NAME="creditaichannel"
CC_NAME="creditai"
CC_VERSION="1.1"
CC_SEQUENCE="2"
CC_SRC_PATH="/etc/hyperledger/fabric/chaincode/creditai"
ORDERER_CA="/etc/hyperledger/fabric/crypto-config/ordererOrganizations/example.com/orderers/orderer.example.com/tls/ca.crt"
ORDERER_ADMIN_TLS_SIGN_CERT="/etc/hyperledger/fabric/crypto-config/ordererOrganizations/example.com/orderers/orderer.example.com/tls/server.crt"
ORDERER_ADMIN_TLS_PRIVATE_KEY="/etc/hyperledger/fabric/crypto-config/ordererOrganizations/example.com/orderers/orderer.example.com/tls/server.key"

echo "=== [1/7] Downloading Go dependencies ==="
cd ${CC_SRC_PATH}
go mod tidy
go mod vendor
cd /etc/hyperledger/fabric

echo "=== [2/7] Creating channel via osnadmin ==="
osnadmin channel join \
  --channelID ${CHANNEL_NAME} \
  --config-block /etc/hyperledger/fabric/channel-artifacts/genesis.block \
  -o orderer.example.com:7053 \
  --ca-file ${ORDERER_CA} \
  --client-cert ${ORDERER_ADMIN_TLS_SIGN_CERT} \
  --client-key ${ORDERER_ADMIN_TLS_PRIVATE_KEY}

sleep 5

echo "=== [3/7] Joining BankOrg peer ==="
export CORE_PEER_TLS_ENABLED=true
export CORE_PEER_LOCALMSPID=BankOrgMSP
export CORE_PEER_ADDRESS=peer0.bankorg.example.com:7051
export CORE_PEER_TLS_ROOTCERT_FILE=/etc/hyperledger/fabric/crypto-config/peerOrganizations/bankorg.example.com/peers/peer0.bankorg.example.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=/etc/hyperledger/fabric/crypto-config/peerOrganizations/bankorg.example.com/users/Admin@bankorg.example.com/msp

peer channel fetch oldest /etc/hyperledger/fabric/channel-artifacts/${CHANNEL_NAME}.block \
  -c ${CHANNEL_NAME} \
  -o orderer.example.com:7050 \
  --tls --cafile ${ORDERER_CA}

peer channel join -b /etc/hyperledger/fabric/channel-artifacts/${CHANNEL_NAME}.block

echo "=== [4/7] Joining RegulatorOrg peer ==="
export CORE_PEER_LOCALMSPID=RegulatorOrgMSP
export CORE_PEER_ADDRESS=peer0.regulatororg.example.com:9051
export CORE_PEER_TLS_ROOTCERT_FILE=/etc/hyperledger/fabric/crypto-config/peerOrganizations/regulatororg.example.com/peers/peer0.regulatororg.example.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=/etc/hyperledger/fabric/crypto-config/peerOrganizations/regulatororg.example.com/users/Admin@regulatororg.example.com/msp
peer channel join -b /etc/hyperledger/fabric/channel-artifacts/${CHANNEL_NAME}.block

echo "=== [5/7] Packaging chaincode ==="
export CORE_PEER_LOCALMSPID=BankOrgMSP
export CORE_PEER_ADDRESS=peer0.bankorg.example.com:7051
export CORE_PEER_TLS_ROOTCERT_FILE=/etc/hyperledger/fabric/crypto-config/peerOrganizations/bankorg.example.com/peers/peer0.bankorg.example.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=/etc/hyperledger/fabric/crypto-config/peerOrganizations/bankorg.example.com/users/Admin@bankorg.example.com/msp

peer lifecycle chaincode package /tmp/${CC_NAME}.tar.gz \
  --path ${CC_SRC_PATH} \
  --lang golang \
  --label ${CC_NAME}_${CC_VERSION}

echo "=== [6/7] Installing on BankOrg peer ==="
peer lifecycle chaincode install /tmp/${CC_NAME}.tar.gz

echo "Installing on RegulatorOrg peer ==="
export CORE_PEER_LOCALMSPID=RegulatorOrgMSP
export CORE_PEER_ADDRESS=peer0.regulatororg.example.com:9051
export CORE_PEER_TLS_ROOTCERT_FILE=/etc/hyperledger/fabric/crypto-config/peerOrganizations/regulatororg.example.com/peers/peer0.regulatororg.example.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=/etc/hyperledger/fabric/crypto-config/peerOrganizations/regulatororg.example.com/users/Admin@regulatororg.example.com/msp
peer lifecycle chaincode install /tmp/${CC_NAME}.tar.gz

echo "=== [7/7] Approving and committing chaincode ==="
export CORE_PEER_LOCALMSPID=BankOrgMSP
export CORE_PEER_ADDRESS=peer0.bankorg.example.com:7051
export CORE_PEER_TLS_ROOTCERT_FILE=/etc/hyperledger/fabric/crypto-config/peerOrganizations/bankorg.example.com/peers/peer0.bankorg.example.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=/etc/hyperledger/fabric/crypto-config/peerOrganizations/bankorg.example.com/users/Admin@bankorg.example.com/msp

CC_PACKAGE_ID=$(peer lifecycle chaincode queryinstalled 2>&1 | grep "${CC_NAME}_${CC_VERSION}" | awk -F 'Package ID: ' '{print $2}' | awk -F ', Label' '{print $1}')
echo "Package ID: ${CC_PACKAGE_ID}"

peer lifecycle chaincode approveformyorg \
  -o orderer.example.com:7050 --ordererTLSHostnameOverride orderer.example.com \
  --tls --cafile ${ORDERER_CA} \
  --channelID ${CHANNEL_NAME} --name ${CC_NAME} \
  --version ${CC_VERSION} --package-id ${CC_PACKAGE_ID} \
  --sequence ${CC_SEQUENCE}

export CORE_PEER_LOCALMSPID=RegulatorOrgMSP
export CORE_PEER_ADDRESS=peer0.regulatororg.example.com:9051
export CORE_PEER_TLS_ROOTCERT_FILE=/etc/hyperledger/fabric/crypto-config/peerOrganizations/regulatororg.example.com/peers/peer0.regulatororg.example.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=/etc/hyperledger/fabric/crypto-config/peerOrganizations/regulatororg.example.com/users/Admin@regulatororg.example.com/msp

peer lifecycle chaincode approveformyorg \
  -o orderer.example.com:7050 --ordererTLSHostnameOverride orderer.example.com \
  --tls --cafile ${ORDERER_CA} \
  --channelID ${CHANNEL_NAME} --name ${CC_NAME} \
  --version ${CC_VERSION} --package-id ${CC_PACKAGE_ID} \
  --sequence ${CC_SEQUENCE}

export CORE_PEER_LOCALMSPID=BankOrgMSP
export CORE_PEER_ADDRESS=peer0.bankorg.example.com:7051
export CORE_PEER_TLS_ROOTCERT_FILE=/etc/hyperledger/fabric/crypto-config/peerOrganizations/bankorg.example.com/peers/peer0.bankorg.example.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=/etc/hyperledger/fabric/crypto-config/peerOrganizations/bankorg.example.com/users/Admin@bankorg.example.com/msp

peer lifecycle chaincode commit \
  -o orderer.example.com:7050 --ordererTLSHostnameOverride orderer.example.com \
  --tls --cafile ${ORDERER_CA} \
  --channelID ${CHANNEL_NAME} --name ${CC_NAME} \
  --version ${CC_VERSION} --sequence ${CC_SEQUENCE} \
  --peerAddresses peer0.bankorg.example.com:7051 \
  --tlsRootCertFiles /etc/hyperledger/fabric/crypto-config/peerOrganizations/bankorg.example.com/peers/peer0.bankorg.example.com/tls/ca.crt \
  --peerAddresses peer0.regulatororg.example.com:9051 \
  --tlsRootCertFiles /etc/hyperledger/fabric/crypto-config/peerOrganizations/regulatororg.example.com/peers/peer0.regulatororg.example.com/tls/ca.crt

echo ""
echo "✅ Chaincode deployed successfully on creditaichannel!"