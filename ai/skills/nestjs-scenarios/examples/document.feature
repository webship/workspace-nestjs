Feature: The backend's OpenAPI document
  The document says which routes need a sign-in and which fields their bodies take, and the answers match it.

  Background:
    Given the API base URL is "/"

  Scenario: The routes and what they need
    Then the backend should document "POST /v1/products"
    And the backend should document "POST /v1/products" as needing a sign-in
    And the backend should document "POST /v1/products" with the required fields "name, price"
    And the backend should document "DELETE /v1/products/{id}" as needing a sign-in

  Scenario: A product added, as documented, and removed again
    Given I am signed in to the backend as "editor"
    When I send a POST request to "/v1/products" with body:
      """
      { "name": "Webship test cup", "price": 800 }
      """
    Then the backend should have accepted the request
    And the backend's answer should match its documented schema
    When I save the JSON property "id" as placeholder "{{product}}"
    Given I am signed in to the backend as "admin"
    When I send a DELETE request to "/v1/products/{{product}}"
    Then the backend should have accepted the request
    And the backend's answer should match its documented schema
