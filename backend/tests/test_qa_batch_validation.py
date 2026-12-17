"""QA batch SANDBOX-178..189: blank (spaces-only) names, mobile format, rate
limits, plain validation messages and User Tracking sign-in rows."""

from sqlalchemy import select

from app.models.logs import UserActionLog


def _error(response):
    assert response.status_code == 400, response.text
    return response.json()["error"][0]


def test_catalogue_product_name_of_only_spaces_is_rejected(client, admin_headers):
    # SANDBOX-181
    error = _error(client.post("/oan/admin/products", headers=admin_headers, json={"product_name": "    "}))
    assert error["field"] == "product_name"
    assert error["message"] == "Product name is required."


def test_endpoint_with_blank_display_name_or_path_is_rejected(client, admin_headers):
    # SANDBOX-182
    product = client.post("/oan/admin/products", headers=admin_headers, json={"product_name": "Farmer"})
    product_id = product.json()["data"]["product_id"]
    base = {"product_id": product_id, "display_name": "Search", "endpoint_url": "/farmers/search",
            "uat_api_url": "https://farmer.example.org"}

    assert _error(client.post("/oan/admin/endpoints", headers=admin_headers,
                              json={**base, "display_name": "   "}))["field"] == "display_name"
    error = _error(client.post("/oan/admin/endpoints", headers=admin_headers, json={**base, "endpoint_url": "   "}))
    assert error["field"] == "endpoint_url"


def test_api_product_blank_display_name_and_negative_limit_are_rejected(client, admin_headers):
    # SANDBOX-186, SANDBOX-184
    base = {"name": "qa-test-spaces", "display_name": "QA", "endpoint_ids": []}
    error = _error(client.post("/oan/admin/api-products", headers=admin_headers, json={**base, "display_name": "  "}))
    assert error["message"] == "Display name is required."

    error = _error(client.post("/oan/admin/api-products", headers=admin_headers,
                               json={**base, "rate_limit_per_minute": -5}))
    assert error["message"] == "Calls per minute must be 1 or more."


def test_data_access_policy_errors_use_plain_words(client, admin_headers):
    # SANDBOX-185
    body = {"name": "qa-policy", "display_name": "QA", "endpoint_ids": [],
            "pm_policy": {"data_controller": "farmer_registry"}}
    message = _error(client.post("/oan/admin/api-products", headers=admin_headers, json=body))["message"]
    assert "allowed_data_scopes" not in message and "data scope" in message


def test_admin_user_mobile_letters_and_blank_first_name_are_rejected(client, admin_headers, master_admin):
    # SANDBOX-187, SANDBOX-188
    body = {"first_name": "Hana", "email_id": "hana@example.org", "login_name": "hana",
            "role_id": master_admin.role_id}
    error = _error(client.post("/oan/admin/users", headers=admin_headers, json={**body, "mobile_no": "abcd123"}))
    assert error["field"] == "mobile_no"

    created = client.post("/oan/admin/users", headers=admin_headers, json={**body, "mobile_no": "+251 911-234567"})
    assert created.status_code == 200, created.text
    assert created.json()["data"]["mobile_no"] == "+251911234567"

    admin_id = created.json()["data"]["admin_id"]
    error = _error(client.put("/oan/admin/users", headers=admin_headers, json={"admin_id": admin_id, "first_name": "  "}))
    assert error["message"] == "First name is required."


def test_role_name_of_only_spaces_has_a_plain_message(client, admin_headers):
    # SANDBOX-189
    error = _error(client.post("/oan/admin/roles", headers=admin_headers, json={"role_name": "   "}))
    assert error["message"] == "Role name is required."


def test_participant_failed_sign_in_and_logout_are_tracked_with_a_name(
    client, db_session, verified_participant, participant_headers
):
    # SANDBOX-179, SANDBOX-180
    wrong = client.post("/oan/participant/auth/login",
                        json={"email_id": verified_participant.email_id, "password": "Wrong#Pass1"})
    assert wrong.status_code == 401

    assert client.post("/oan/participant/auth/logout", headers=participant_headers).status_code == 200

    rows = {row.action: row for row in db_session.scalars(select(UserActionLog)).all()}
    failed = rows["PARTICIPANT_LOGIN_FAILED"]
    assert failed.actor_type == "participant"
    assert failed.actor_name == verified_participant.display_name
    assert rows["PARTICIPANT_LOGOUT"].actor_name == verified_participant.display_name


def test_manual_endpoint_needs_a_uat_base_url(client, admin_headers):
    product = client.post("/oan/admin/products", headers=admin_headers, json={"product_name": "Grievance"})
    product_id = product.json()["data"]["product_id"]
    base = {"product_id": product_id, "display_name": "List grievances", "endpoint_url": "/v1/grievances",
            "method": "GET"}

    for missing in ({}, {"uat_api_url": ""}, {"uat_api_url": "   "}):
        error = _error(client.post("/oan/admin/endpoints", headers=admin_headers, json={**base, **missing}))
        assert error["field"] == "uat_api_url"

    created = client.post("/oan/admin/endpoints", headers=admin_headers,
                          json={**base, "uat_api_url": " https://grievance.example.org "})
    assert created.status_code == 200, created.text
    endpoint_id = created.json()["data"]["endpoint_id"]
    detail = client.get(f"/oan/admin/endpoints/{endpoint_id}", headers=admin_headers).json()["data"]
    assert detail["uat_api_url"] == "https://grievance.example.org"

    # Editing other fields keeps the URL; clearing it is refused.
    edited = client.put("/oan/admin/endpoints", headers=admin_headers,
                        json={"endpoint_id": endpoint_id, "display_name": "All grievances"})
    assert edited.status_code == 200, edited.text
    error = _error(client.put("/oan/admin/endpoints", headers=admin_headers,
                              json={"endpoint_id": endpoint_id, "uat_api_url": ""}))
    assert error["field"] == "uat_api_url"
