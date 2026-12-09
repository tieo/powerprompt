// tier: full
// tags: topic=engineering content=statement,code anim=none lang=en amount=one-word,normal look=none

#scene[
  #state[Idempotent.]
  #state[
    ```http
    PUT /users/42
    PUT /users/42
    PUT /users/42
    ```
    Three requests, one result.
  ]
  #notes[RFC 9110, section 9.2.2: PUT, DELETE and the safe methods are idempotent; sending the same request several times has the same effect on the server as sending it once.]
]
