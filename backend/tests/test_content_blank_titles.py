"""SANDBOX-194: console content cannot be saved with a title of only spaces."""


def _term(client, headers, **body):
    return client.post(
        "/oan/admin/terms",
        json={"sidebar_title": "Privacy", "term_content": "<p>Text</p>", **body},
        headers=headers,
    )


def test_term_title_of_only_spaces_is_rejected_on_create_and_edit(client, admin_headers):
    response = _term(client, admin_headers, sidebar_title="   ")
    assert response.status_code == 400
    assert response.json()["error"][0]["field"] == "sidebar_title"

    created = _term(client, admin_headers)
    assert created.status_code == 200, created.text
    table_id = created.json()["data"]["table_id"]

    edited = client.put(
        "/oan/admin/terms",
        json={"table_id": table_id, "sidebar_title": "   "},
        headers=admin_headers,
    )
    assert edited.status_code == 400
    assert edited.json()["error"][0]["field"] == "sidebar_title"


def test_term_title_is_saved_without_surrounding_spaces(client, admin_headers):
    created = _term(client, admin_headers, sidebar_title="  Data use  ")
    assert created.status_code == 200, created.text
    assert created.json()["data"]["sidebar_title"] == "Data use"


def test_faq_type_and_question_of_only_spaces_are_rejected(client, admin_headers):
    response = client.post("/oan/admin/faq-types", json={"faq_type": "    "}, headers=admin_headers)
    assert response.status_code == 400
    response = client.post(
        "/oan/admin/faqs",
        json={"type_id": 1, "question": "     ", "answer": "a"},
        headers=admin_headers,
    )
    assert response.status_code == 400
