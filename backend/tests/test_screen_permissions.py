"""A role granted one console screen reaches that screen, with or without its section."""

from app.core.permissions import Permission
from tests.test_security_audit import _limited_admin


def test_faq_type_alone_manages_faq_categories_and_nothing_else(client, db_session):
    _, headers = _limited_admin(db_session, client, [Permission.FAQ_TYPE])

    created = client.post(
        "/oan/admin/faq-types", json={"faq_type": "Billing", "locale": "am"}, headers=headers
    )
    assert created.status_code == 200, created.text
    type_id = created.json()["data"]["type_id"]
    listed = client.post("/oan/admin/faq-types/list", json={}, headers=headers)
    assert listed.status_code == 200

    edited = client.put(
        "/oan/admin/faq-types",
        json={"type_id": type_id, "faq_type": "Payments", "sort_order": 3},
        headers=headers,
    )
    assert edited.status_code == 200, edited.text
    assert edited.json()["data"]["faq_type"] == "Payments"
    # Fields the console does not send keep their value.
    assert edited.json()["data"]["locale"] == "am"

    assert client.get("/oan/admin/lookups/category", headers=headers).status_code == 403
    assert client.post("/oan/admin/faqs/list", json={}, headers=headers).status_code == 403


def test_each_content_and_master_screen_needs_only_its_own_permission(client, db_session):
    _, headers = _limited_admin(db_session, client, [Permission.FAQS, Permission.CATEGORY])

    assert client.post("/oan/admin/faqs/list", json={}, headers=headers).status_code == 200
    assert client.get("/oan/admin/faq-types/dropdown", headers=headers).status_code == 200
    assert client.get("/oan/admin/lookups/category", headers=headers).status_code == 200
    assert client.post("/oan/admin/terms/list", json={}, headers=headers).status_code == 403
    assert client.post("/oan/admin/email-templates/list", json={}, headers=headers).status_code == 403
