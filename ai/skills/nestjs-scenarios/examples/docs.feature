Feature: The backend's docs
  The docs list the routes, try them out, and take an account's token.

  # The docs are drawn by JavaScript. A refusal a try-out asks for is logged by the browser as a console error: these
  # scenarios ask for none (the skill says how to let an exact one through).

  Background:
    Given the API base URL is "/"
    When I open the backend's docs

  @needs-javascript
  Scenario: The docs list the routes, and anyone tries the list out
    Then the backend's docs should list "GET /v1/products"
    And the backend's docs should list "POST /v1/products"
    When I try out "GET /v1/products" in the backend's docs
    Then the backend's docs should show the answer 200 saying "Notebook"

  @needs-javascript
  Scenario: Authorized, the editor adds a product, and the admin removes it
    When I authorize the backend's docs as "editor"
    And I try out "POST /v1/products" in the backend's docs with:
      """
      { "name": "Webship test lamp", "price": 2500 }
      """
    Then the backend's docs should show the answer 201 saying "Webship test lamp"
    When I save the "id" of the backend's docs' answer as placeholder "{{product}}"
    Given I am signed in to the backend as "admin"
    When I send a DELETE request to "/v1/products/{{product}}"
    Then the backend should have accepted the request
