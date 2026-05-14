#!/bin/bash
set -e

echo "=== [1/3] Generating crypto material ==="
cryptogen generate \
  --config=/etc/hyperledger/fabric/crypto-config.yaml \
  --output=/etc/hyperledger/fabric/crypto-config

echo "=== [2/3] Creating channel-artifacts folder ==="
mkdir -p /etc/hyperledger/fabric/channel-artifacts

echo "=== [3/3] Generating channel genesis block ==="
export FABRIC_CFG_PATH=/etc/hyperledger/fabric

configtxgen \
  -profile TwoOrgsChannel \
  -outputBlock /etc/hyperledger/fabric/channel-artifacts/genesis.block \
  -channelID creditaichannel

echo "✅ Crypto + channel artifacts generated successfully"