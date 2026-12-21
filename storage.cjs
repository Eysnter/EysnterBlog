const S3rver = require('s3rver')
const fs = require('node:fs')
const { DUMMY_ACCOUNT } = require('s3rver/lib/models/account')
const key = fs.readFileSync('.local/storage.txt','utf8').trim()
DUMMY_ACCOUNT.revokeAccessKey('S3RVER')
DUMMY_ACCOUNT.createKeyPair('phase1', key)
new S3rver({port:19001,address:'127.0.0.1',silent:true,directory:'.local/objects',
 configureBuckets:[{name:'phase1-files'}]}).run().catch(e=>{console.error(e);process.exit(1)})

