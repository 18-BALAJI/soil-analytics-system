# Database Entity-Relationship & Schema Reference

**Database Engine:** PostgreSQL  
**Canonical Schema Source:** Alembic migrations (`alembic upgrade head`, current head `b4e8c2d91f30`). *(Note: root `database_schema.sql` is an early pre-auth baseline dump superseded by Alembic revisions `46d31ba978fb` through `b4e8c2d91f30`.)*

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned_to
    USERS ||--o{ REFRESH_TOKENS : holds
    USERS ||--o{ LOGIN_AUDIT_LOGS : logs
    USERS ||--o{ SOIL_FIELDS : owns
    USERS ||--o{ SOIL_RECORDS : owns
    USERS ||--o{ SOIL_IMAGES : owns
    SOIL_FIELDS ||--o{ SOIL_RECORDS : groups
    SOIL_RECORDS ||--o{ SOIL_IMAGES : attaches

    USERS {
        int id PK
        string full_name
        string normalized_email UK
        string phone_number UK
        string password_hash
        boolean is_verified
        boolean is_active
        int failed_login_attempts
        timestamptz locked_until
        timestamptz created_at
        timestamptz updated_at
    }

    ROLES {
        int id PK
        string name UK "ADMIN | AGRONOMIST | FARMER"
    }

    SOIL_FIELDS {
        int id PK
        string field_code UK
        string farm_name
        string field_name
        string location
        float area_value
        string area_unit "acres | hectares | sq_m"
        string current_crop
        timestamptz last_sampled_at
        int owner_id FK "SET NULL"
        timestamptz created_at
        timestamptz updated_at
    }

    SOIL_RECORDS {
        int id PK
        string sample_code UK
        string farm_field "legacy/display compatibility"
        int field_id FK "soil_fields.id ON DELETE SET NULL"
        int owner_id FK "users.id ON DELETE SET NULL"
        float nitrogen
        float phosphorus
        float potassium
        float ph
        float organic_matter
        float moisture
        timestamptz created_at
    }

    SOIL_IMAGES {
        int image_id PK
        int soil_id FK "soil_records.id ON DELETE SET NULL"
        int owner_id FK "users.id ON DELETE SET NULL"
        string original_filename
        string image_name UK
        text image_path
        text processed_image_path
        int width
        int height
        string processing_status
        timestamptz uploaded_at
    }
```

## 2. Migration Revision Chain (`database/migrations/versions/`)
1. `46d31ba978fb` — Initial `soil_records` table.
2. `2b6f0c9d4a12` — `farm_field` + `soil_images` table & metadata.
3. `6c1e8a73b521` — Align `soil_images.uploaded_at`.
4. `9d3f2b6c1458` — Align `soil_images` foreign key.
5. `31a4d8c29e70` — Set `soil_images.soil_id` `ON DELETE SET NULL`.
6. `a91c7e2f4d10` — Add `users`, `roles`, `user_roles`, `otp_verifications`, `refresh_tokens`, `login_audit_logs`, and `owner_id` ownership columns.
7. `b4e8c2d91f30` — Add `soil_fields` table and nullable indexed `soil_records.field_id` FK (`ON DELETE SET NULL`). Tested cleanly for `upgrade -> downgrade -> upgrade` reversibility without data loss.
