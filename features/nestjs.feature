Feature: The NestJS plugin on the dashboard
  Once the plugin is activated and installed, the sites folders offer the NestJS builder, each AI folder lists the
  items of its kind the plugin ships, and the Plugins page lists the plugin with what it ships.

  # Settings lists every plugin that was added; the package and what the plugin ships are on its own page.
  Scenario: Settings lists the plugin, and its own page names its package and what it ships
    Given I am on "/settings"
     Then I should see "NestJS"
     When I go to "/settings/plugin/nestjs"
     Then I should see "@webship.co/workspace-nestjs"
      And I should see "cmd-nestjs-project.sh"
      And I should see "nestjs-app-builder"

  Scenario: A sites folder offers the NestJS builder
    Given I am on "/dev"
     Then "option[value='cmd-nestjs-project.sh']" should be attached

  # The AI folders are searched by name: with every plugin on, a folder lists more than one page of items.
  Scenario: The AI Agents folder lists the agents the plugin ships
    Given I am on "/ai-agents?q=nestjs-"
     Then I should see "nestjs-app-builder"
      And I should see "nestjs-tester"

  Scenario: The AI Skills folder lists the skill the plugin ships
    Given I am on "/ai-skills?q=nestjs-scenarios"
     Then I should see "nestjs-scenarios"

  Scenario: The AI Commands folder lists the command the plugin ships
    Given I am on "/ai-commands?q=nestjs-test"
     Then I should see "nestjs-test"

  Scenario: The AI Prompts folder lists the prompts the plugin ships
    Given I am on "/ai-prompts?q=nestjs-"
     Then I should see "nestjs-build-and-test"
      And I should see "nestjs-scenarios-for-an-app"
