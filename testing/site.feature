Feature: The backend answers, refuses what it must and documents itself
  As the owner of the backend
  I want its accounts to sign in, its routes to answer and refuse as Nest writes it, and its docs to list its routes
  So that a build that came out broken is caught before anything else is tested

  # Placed by the workspace's testing setup for the demo template, as a starting point: it is yours to change. The
  # requests are webship-js's own API steps; the steps of the NestJS step pack sign them in through the backend's
  # sign-in (/v1/auth/login, set in cucumber.js) and read the answers. What a scenario adds, it removes.

  Background:
    Given the API base URL is "/"

  @critical
  Scenario: An account signs in, and the backend knows who it is
    Given I am signed in to the backend as "editor"
    When I send a GET request to "/v1/auth/profile"
    Then the backend should have accepted the request
    And the API response should have "role" equal to "editor"

  @critical
  Scenario: The ValidationPipe refuses each field it does not take
    Given I am signed in to the backend as "editor"
    When I send a POST request to "/v1/products" with body:
      """
      { "name": "", "price": -1 }
      """
    Then the backend should have refused "name" with "should not be empty"
    And the backend should have refused "price" with "must not be less than 0"

  @critical
  Scenario: An editor adds a product, and only an admin removes it
    Given I am signed in to the backend as "editor"
    When I send a POST request to "/v1/products" with body:
      """
      { "name": "Webship test mug", "price": 1200 }
      """
    Then the backend should have accepted the request
    And the backend's answer should match its documented schema
    When I save the JSON property "id" as placeholder "{{product}}"
    And I send a DELETE request to "/v1/products/{{product}}"
    Then the backend should have refused me as not allowed
    Given I am signed in to the backend as "admin"
    When I send a DELETE request to "/v1/products/{{product}}"
    Then the backend should have accepted the request

  Scenario: A route the backend does not have
    When I send a GET request to "/v1/nope"
    Then the backend should have found no route for the request

  Scenario: The backend is healthy
    When I send a GET request to "/v1/health"
    Then the backend should be healthy
    And the backend's "memory_heap" check should be "up"

  @needs-javascript
  Scenario: The docs list the routes, and try one out
    When I open the backend's docs
    Then the backend's docs should list "POST /v1/products"
    When I try out "GET /v1/products" in the backend's docs
    Then the backend's docs should show the answer 200 saying "Notebook"
