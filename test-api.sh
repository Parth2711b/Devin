#!/usr/bin/env bash
# ==============================================================================
# Devin AI Platform - Full API & Project Creation Test Suite
# ==============================================================================
# Usage:
#   chmod +x test-api.sh
#   ./test-api.sh [API_BASE_URL]
# Example:
#   ./test-api.sh http://localhost:3000
# ==============================================================================

set -u

BASE_URL="${1:-http://localhost:3000}"
TIMESTAMP="$(date +%s)"
TEST_EMAIL="test-${TIMESTAMP}@example.com"
ORG_NAME="Test Org ${TIMESTAMP}"
ORG_SLUG="test-org-${TIMESTAMP}"
PROJECT_NAME="Test Project ${TIMESTAMP}"

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m' # No Color

PASSED=0
FAILED=0

echo -e "\n${BOLD}${CYAN}====================================================${NC}"
echo -e "${BOLD}${CYAN}   Devin AI Platform - End-to-End API Test Suite     ${NC}"
echo -e "${BOLD}${CYAN}====================================================${NC}"
echo -e "Target API Base: ${YELLOW}${BASE_URL}${NC}\n"

# 0. Check connectivity
echo -n "Checking API server connectivity... "
if ! curl -s --max-time 3 "${BASE_URL}/api/docs" > /dev/null 2>&1 && ! curl -s --max-time 3 "${BASE_URL}/" > /dev/null 2>&1; then
    echo -e "${RED}FAILED${NC}"
    echo -e "${RED}Error: Server at ${BASE_URL} is not responding.${NC}"
    echo -e "Make sure you started the backend with:\n  ${YELLOW}cd apps/api && npm run start:dev${NC}\n"
    exit 1
fi
echo -e "${GREEN}OK${NC}"

run_test() {
    local name="$1"
    local command="$2"
    local expected_code="$3"

    echo -ne "Testing: ${name}... "
    local response
    response=$(eval "$command" 2>/dev/null)
    local status_code
    status_code=$(echo "$response" | tail -n1)
    local body
    body=$(echo "$response" | sed '$d')

    if [ "$status_code" -eq "$expected_code" ]; then
        echo -e "${GREEN}PASS${NC} (HTTP $status_code)"
        PASSED=$((PASSED + 1))
        LAST_BODY="$body"
        return 0
    else
        echo -e "${RED}FAIL${NC} (Expected $expected_code, got $status_code)"
        echo -e "   Response: ${body}"
        FAILED=$((FAILED + 1))
        LAST_BODY="$body"
        return 1
    fi
}

# 1. Dev Login
run_test "1. Auth Dev Login (POST /auth/dev-login)" \
    "curl -s -w '\n%{http_code}' -X POST '${BASE_URL}/auth/dev-login' -H 'Content-Type: application/json' -d '{\"email\": \"${TEST_EMAIL}\"}'" \
    201

TOKEN=$(echo "$LAST_BODY" | grep -o '"access_token":"[^"]*' | cut -d'"' -f4)
if [ -z "$TOKEN" ]; then
    echo -e "${RED}Failed to extract access_token. Aborting tests.${NC}"
    exit 1
fi

AUTH_HEADER="Authorization: Bearer ${TOKEN}"

# 2. Get Me
run_test "2. Get Current User (GET /auth/me)" \
    "curl -s -w '\n%{http_code}' '${BASE_URL}/auth/me' -H '${AUTH_HEADER}'" \
    200

# 3. Create Organization
run_test "3. Create Organization (POST /orgs)" \
    "curl -s -w '\n%{http_code}' -X POST '${BASE_URL}/orgs' -H '${AUTH_HEADER}' -H 'Content-Type: application/json' -d '{\"name\": \"${ORG_NAME}\", \"slug\": \"${ORG_SLUG}\"}'" \
    201

ORG_ID=$(echo "$LAST_BODY" | grep -o '"id":"[^"]*' | head -n1 | cut -d'"' -f4)

# 4. List Organizations
run_test "4. List Organizations (GET /orgs)" \
    "curl -s -w '\n%{http_code}' '${BASE_URL}/orgs' -H '${AUTH_HEADER}'" \
    200

# 5. Create Project (The core feature requested by user)
run_test "5. Create Project (POST /orgs/:id/projects)" \
    "curl -s -w '\n%{http_code}' -X POST '${BASE_URL}/orgs/${ORG_ID}/projects' -H '${AUTH_HEADER}' -H 'Content-Type: application/json' -d '{\"name\": \"${PROJECT_NAME}\", \"slug\": \"test-project\", \"description\": \"Integration test repo\", \"techStack\": [\"Node.js\", \"TypeScript\"]}'" \
    201

PROJECT_ID=$(echo "$LAST_BODY" | grep -o '"id":"[^"]*' | head -n1 | cut -d'"' -f4)

# 6. Verify duplicate project name is handled cleanly (Conflict 409)
run_test "6. Duplicate Project Name Conflict Check (409 Conflict)" \
    "curl -s -w '\n%{http_code}' -X POST '${BASE_URL}/orgs/${ORG_ID}/projects' -H '${AUTH_HEADER}' -H 'Content-Type: application/json' -d '{\"name\": \"${PROJECT_NAME}\", \"slug\": \"test-project-2\"}'" \
    409

# 7. List Projects for Org
run_test "7. List Projects for Org (GET /orgs/:id/projects)" \
    "curl -s -w '\n%{http_code}' '${BASE_URL}/orgs/${ORG_ID}/projects' -H '${AUTH_HEADER}'" \
    200

# 8. Create Environment Variable
run_test "8. Create Project Env Var (POST /projects/:id/env-vars)" \
    "curl -s -w '\n%{http_code}' -X POST '${BASE_URL}/projects/${PROJECT_ID}/env-vars' -H '${AUTH_HEADER}' -H 'Content-Type: application/json' -d '{\"key\": \"TEST_KEY\", \"value\": \"secret123\"}'" \
    201

# 9. List Environment Variables
run_test "9. List Project Env Vars (GET /projects/:id/env-vars)" \
    "curl -s -w '\n%{http_code}' '${BASE_URL}/projects/${PROJECT_ID}/env-vars' -H '${AUTH_HEADER}'" \
    200

# 10. Create Session
run_test "10. Create Workspace Session (POST /projects/:id/sessions)" \
    "curl -s -w '\n%{http_code}' -X POST '${BASE_URL}/projects/${PROJECT_ID}/sessions' -H '${AUTH_HEADER}' -H 'Content-Type: application/json' -d '{\"title\": \"Integration Test Session\"}'" \
    201

SESSION_ID=$(echo "$LAST_BODY" | grep -o '"id":"[^"]*' | head -n1 | cut -d'"' -f4)

# 11. Git Status Endpoint
run_test "11. Git Status (GET /sessions/:id/git/status)" \
    "curl -s -w '\n%{http_code}' '${BASE_URL}/sessions/${SESSION_ID}/git/status' -H '${AUTH_HEADER}'" \
    200

# 12. Stop Session Endpoint
run_test "12. Stop Session (POST /sessions/:id/stop)" \
    "curl -s -w '\n%{http_code}' -X POST '${BASE_URL}/sessions/${SESSION_ID}/stop' -H '${AUTH_HEADER}'" \
    201

# 13. Stop Agent Prompt Endpoint
run_test "13. Stop Agent Prompt (POST /sessions/:id/prompt/stop)" \
    "curl -s -w '\n%{http_code}' -X POST '${BASE_URL}/sessions/${SESSION_ID}/prompt/stop' -H '${AUTH_HEADER}'" \
    201

# 14. Delete Project Cleanup
run_test "14. Delete Project (DELETE /projects/:id)" \
    "curl -s -w '\n%{http_code}' -X DELETE '${BASE_URL}/projects/${PROJECT_ID}' -H '${AUTH_HEADER}'" \
    200

# 15. Delete Organization Cleanup
run_test "15. Delete Organization (DELETE /orgs/:id)" \
    "curl -s -w '\n%{http_code}' -X DELETE '${BASE_URL}/orgs/${ORG_ID}' -H '${AUTH_HEADER}'" \
    200

echo -e "\n${BOLD}${CYAN}====================================================${NC}"
echo -e "${BOLD}Results:${NC} ${GREEN}${PASSED} passed${NC}, ${RED}${FAILED} failed${NC}"
echo -e "${BOLD}${CYAN}====================================================${NC}\n"

if [ "$FAILED" -eq 0 ]; then
    echo -e "${GREEN}All testcases completed successfully! All endpoints and Add Project are fully functional.${NC}\n"
    exit 0
else
    echo -e "${RED}Some tests failed. Check error logs above.${NC}\n"
    exit 1
fi

