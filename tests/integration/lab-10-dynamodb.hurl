# tests/integration/lab-10-dynamodb.hurl


############################################
# 1. POST first JSON fragment
############################################
POST http://localhost:8080/v1/fragments
Content-Type: application/json
[BasicAuth]
user1@email.com:password1

{ "service": "DynamoDB" }

HTTP/1.1 201

[Captures]
fragment1_url: header "Location"


############################################
# 2. GET fragment 1 INFO (metadata)
############################################
GET {{fragment1_url}}/info
[BasicAuth]
user1@email.com:password1

HTTP/1.1 200


############################################
# 3. POST second MARKDOWN fragment
############################################
POST http://localhost:8080/v1/fragments
Content-Type: text/markdown
[BasicAuth]
user1@email.com:password1

`DynamoDB is **great**.`

HTTP/1.1 201

[Captures]
fragment2_url: header "Location"


############################################
# 4. GET fragment 2 INFO (metadata)
############################################
GET {{fragment2_url}}/info
[BasicAuth]
user1@email.com:password1

HTTP/1.1 200


############################################
# 5. GET all fragments (ids only)
############################################
GET http://localhost:8080/v1/fragments
[BasicAuth]
user1@email.com:password1

HTTP/1.1 200


############################################
# 6. DELETE first fragment
############################################
DELETE {{fragment1_url}}
[BasicAuth]
user1@email.com:password1

HTTP/1.1 200


############################################
# 7. Confirm first fragment is gone
############################################
GET {{fragment1_url}}
[BasicAuth]
user1@email.com:password1

HTTP/1.1 404


############################################
# 8. GET all fragments again
############################################
GET http://localhost:8080/v1/fragments
[BasicAuth]
user1@email.com:password1

HTTP/1.1 200
