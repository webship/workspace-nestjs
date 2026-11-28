Feature: The backend's answers
  Its accounts sign in, it refuses what it must in Nest's own words, and it has no route for what it does not serve.

  Background:
    Given the API base URL is "/"

  Scenario: A signed-in account, and who the backend says it is
    Given I am signed in to the backend as "editor"
    When I send a GET request to "/v1/auth/profile"
    Then the backend should have accepted the request
    And the API response should have "username" equal to "editor"

  Scenario: The ValidationPipe refuses each field it does not take
    Given I am signed in to the backend as "editor"
    When I send a POST request to "/v1/products" with body:
      """
      { "name": "", "price": -1, "colour": "red" }
      """
    Then the backend should have refused "name" with "should not be empty"
    And the backend should have refused "price" with "must not be less than 0"
    And the backend should have refused "colour" with "should not exist"

  Scenario: Not signed in, then not allowed
    When I send a DELETE request to "/v1/products/1"
    Then the backend should have refused me as not signed in
    Given I am signed in to the backend as "editor"
    When I send a DELETE request to "/v1/products/1"
    Then the backend should have refused me as not allowed

  Scenario: A product the shop does not have, and a route the backend does not have
    When I send a GET request to "/v1/products/99"
    Then the backend should have answered 404 with "Product 99 not found"
    When I send a GET request to "/v1/nope"
    Then the backend should have found no route for the request

  Scenario: The backend is healthy
    When I send a GET request to "/v1/health"
    Then the backend should be healthy
    And the backend's "memory_heap" check should be "up"
