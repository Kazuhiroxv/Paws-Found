/* global window */
// ERD content for diagrams.html, taken from the local development database
// (information_schema, MySQL 8.4, 26 Nov 2026; push_subscriptions added 30 Nov 2026; saved_searches and sms_messages 4 Dec 2026). Positions are hand-placed.
window.ERD_DATA = {
  core: {
    entities: [
      { name: 'users', x: 20, y: 20, f: ['PK user_id:INT', 'first_name:VARCHAR(60)', 'last_name:VARCHAR(60)', 'email UQ:VARCHAR(190)', 'password_hash:VARCHAR(255)', 'contact_number:VARCHAR(30)', 'role:ENUM user|staff|admin', 'admin_level:ENUM', 'account_status:ENUM', 'session_version:INT', 'sms_alerts:BOOLEAN', 'created_at:TIMESTAMP'] },
      { name: 'report_drafts', x: 20, y: 330, f: ['PK draft_id:INT', 'FK user_id:INT', 'FK category_id:INT', 'FK area_code:CHAR(10)', 'FK city_code:CHAR(10)', 'report_type:ENUM', 'pet details…:(as report)', 'updated_at:TIMESTAMP'] },
      { name: 'moderation_cases', x: 20, y: 560, f: ['PK case_id:INT', 'FK report_id:INT', 'FK reported_by_user_id:INT', 'FK resolved_by_admin_id:INT', 'reason:ENUM', 'case_status:ENUM', 'resolution_note:VARCHAR(255)', 'created_at:TIMESTAMP'] },
      { name: 'notifications', x: 20, y: 800, f: ['PK notification_id:INT', 'FK user_id:INT', 'FK report_id:INT', 'FK match_id:INT', 'notification_type:ENUM (17)', 'title:VARCHAR(160)', 'is_read:BOOLEAN', 'created_at:TIMESTAMP'] },
      { name: 'pet_reports', x: 650, y: 20, f: ['PK report_id:INT', 'FK user_id:INT', 'FK category_id:INT', 'FK breed_id:INT', 'FK location_id:INT', 'report_type:ENUM lost|found', 'status:ENUM (4)', 'publication_status:ENUM (4)', 'content_version:INT', 'pet_name:VARCHAR(80)', 'pet_size / pet_sex:ENUM', 'primary_color:VARCHAR(40)', 'distinct_features:TEXT', 'description:TEXT', 'incident_date:DATE', 'show_email / show_phone:BOOLEAN', 'created_at:TIMESTAMP'] },
      { name: 'report_images', x: 330, y: 230, f: ['PK image_id:INT', 'FK report_id:INT', 'image_path:VARCHAR(255)', 'is_primary_photo:BOOLEAN', 'is_public:BOOLEAN', 'content_sha256:CHAR(64)', 'phash:CHAR(16)', 'pet_box:VARCHAR(40)'] },
      { name: 'report_revisions', x: 330, y: 432, f: ['PK revision_id:INT', 'FK report_id:INT', 'FK submitted_by:INT', 'FK reviewed_by:INT', 'revision_number:SMALLINT', 'base_version:INT', 'status:ENUM (4)', 'proposed_changes:JSON', 'review_note:VARCHAR(255)'] },
      { name: 'revision_images', x: 330, y: 690, f: ['PK revision_image_id:INT', 'FK revision_id:INT', 'file_name:VARCHAR(64)', 'alt_text:VARCHAR(180)', 'pet_box:VARCHAR(40)'] },
      { name: 'status_logs', x: 330, y: 824, f: ['PK log_id:INT', 'FK report_id:INT', 'FK updated_by_user_id:INT', 'previous_status:ENUM', 'new_status:ENUM', 'note:VARCHAR(255)', 'created_at:TIMESTAMP'] },
      { name: 'publication_logs', x: 650, y: 830, f: ['PK log_id:INT', 'FK report_id:INT', 'FK actor_user_id:INT', 'previous_state:ENUM', 'new_state:ENUM', 'note:VARCHAR(255)', 'created_at:TIMESTAMP'] },
      { name: 'match_claims', x: 980, y: 20, f: ['PK match_id:INT', 'FK lost_report_id:INT', 'FK found_report_id:INT', 'FK submitted_by_user_id:INT', 'FK reviewed_by_user_id:INT', 'match_score:TINYINT 0–100', 'match_status:ENUM (6)', 'proof_notes:TEXT', 'staff_notes:TEXT'] },
      { name: 'match_signals', x: 1310, y: 20, f: ['PK signal_id:INT', 'FK match_id:INT', 'signal_key:ENUM (7)', 'is_matched:BOOLEAN', 'weight:TINYINT', 'detail:VARCHAR(255)'] },
      { name: 'locations', x: 980, y: 330, f: ['PK location_id:INT', 'FK city_code:CHAR(10)', 'label:VARCHAR(160)', 'city:VARCHAR(80)', 'province:VARCHAR(80)', 'latitude / longitude:DECIMAL(9,6)', 'precision:ENUM'] },
      { name: 'ph_cities', x: 980, y: 540, f: ['PK city_code:CHAR(10)', 'FK area_code:CHAR(10)', 'city_name:VARCHAR(80)', 'is_city:BOOLEAN'] },
      { name: 'ph_areas', x: 980, y: 680, f: ['PK area_code:CHAR(10)', 'area_name UQ:VARCHAR(80)', 'area_type:ENUM'] },
      { name: 'ph_city_boundaries', x: 1310, y: 540, f: ['PK,FK city_code:CHAR(10)', 'center_lat / center_lng:DECIMAL', 'min/max lat, lng:DECIMAL', 'boundary:GEOMETRY'] },
      { name: 'pet_categories', x: 1310, y: 230, f: ['PK category_id:INT', 'category_code UQ:VARCHAR(30)', 'category_name:VARCHAR(60)', 'is_active:BOOLEAN'] },
      { name: 'pet_breeds', x: 1310, y: 380, f: ['PK breed_id:INT', 'FK category_id:INT', 'breed_name:VARCHAR(80)', 'is_listed:BOOLEAN'] },
      { name: 'pet_colours', x: 1310, y: 760, kind: 'ref', f: ['PK colour_code:VARCHAR(20)', 'colour_name UQ:VARCHAR(30)', 'sort_order:SMALLINT', '(checked by the API, not an FK)'] },
    ],
    rels: [
      ['users', 'pet_reports', 'files'], ['users', 'report_drafts', ''],
      ['pet_reports', 'report_images', 'has'], ['pet_reports', 'report_revisions', ''], ['report_revisions', 'revision_images', ''],
      ['pet_reports', 'status_logs', 'history'], ['pet_reports', 'publication_logs', ''], ['pet_reports', 'moderation_cases', ''],
      ['pet_reports', 'match_claims', 'lost / found side'], ['match_claims', 'match_signals', '7 signals'],       ['locations', 'pet_reports', 'place'], ['ph_cities', 'locations', ''], ['ph_areas', 'ph_cities', ''], ['ph_cities', 'ph_city_boundaries', '1 : 0..1'],
      ['pet_categories', 'pet_reports', 'species'], ['pet_categories', 'pet_breeds', ''], ['pet_breeds', 'pet_reports', ''],
    ],
  },
  support: {
    entities: [
      { name: 'users', x: 620, y: 250, f: ['PK user_id:INT', 'email UQ:VARCHAR(190)', 'role / admin_level:ENUM', 'account_status:ENUM', 'session_version:INT'] },
      { name: 'auth_tokens', x: 20, y: 20, kind: 'sec', f: ['PK token_id:INT', 'FK user_id:INT', 'purpose:ENUM (3)', 'token_hash UQ:CHAR(64)', 'target_email:VARCHAR(190)', 'expires_at / used_at:TIMESTAMP'] },
      { name: 'login_attempts', x: 20, y: 250, kind: 'sec', f: ['PK attempt_id:INT', 'FK user_id:INT', 'email UQ:VARCHAR(190)', 'failed_count:TINYINT', 'locked_at:TIMESTAMP'] },
      { name: 'privacy_consents', x: 20, y: 450, kind: 'sec', f: ['PK consent_id:INT', 'FK user_id:INT', 'notice_version:VARCHAR(20)', 'consented_at:TIMESTAMP', 'ip_address:VARCHAR(45)'] },
      { name: 'user_sessions', x: 1220, y: 20, kind: 'sec', f: ['PK session_record_id:INT', 'FK user_id:INT', 'session_reference UQ:CHAR(32)', 'ip_address / user_agent:VARCHAR', 'started / last_seen / ended_at:TIMESTAMP', 'end_reason:ENUM (9)'] },
      { name: 'user_activity_logs', x: 1220, y: 270, kind: 'sec', f: ['PK activity_id:INT', 'FK user_id:INT', 'FK session_record_id:INT', 'action:VARCHAR(40)', 'route:VARCHAR(200)', 'target_type / target_id', 'created_at:TIMESTAMP'] },
      { name: 'audit_logs', x: 1220, y: 500, kind: 'sec', f: ['PK audit_id:INT', 'FK actor_user_id:INT', 'action:ENUM (20)', 'target_type / target_id', 'outcome:ENUM', 'ip_address:VARCHAR(45)'] },
      { name: 'ai_requests', x: 620, y: 440, kind: 'ai', f: ['PK ai_request_id:INT', 'FK user_id:INT', 'feature / provider / model:VARCHAR', 'mode:ENUM live|test', 'outcome:ENUM (8)', 'latency_ms, input/output_units:INT', 'accepted:ENUM all|some|none'] },
      { name: 'image_embeddings', x: 620, y: 700, kind: 'ai', f: ['PK,FK image_id:INT', 'PK model:VARCHAR(60)', 'dimensions:SMALLINT', 'source_sha256:CHAR(64)', 'vector:VARBINARY(8192)'] },
      { name: 'report_images', x: 330, y: 640, f: ['PK image_id:INT', 'FK report_id:INT', '(see Figure 12)'] },
      { name: 'auth_rate_limits', x: 940, y: 20, kind: 'sec', f: ['PK rate_limit_id:INT', 'action:VARCHAR(40)', 'subject_hash:CHAR(64)', 'attempt_count:SMALLINT'] },
      { name: 'push_subscriptions', x: 420, y: 20, kind: 'sec', f: ['PK push_subscription_id:INT', 'FK user_id:INT', 'endpoint:VARCHAR(600)', 'endpoint_hash UQ:CHAR(64)', 'created_at:TIMESTAMP'] },
      { name: 'saved_searches', x: 20, y: 640, kind: 'sec', f: ['PK saved_search_id:INT', 'FK user_id:INT', 'filters:JSON', 'label:VARCHAR(120)', 'created_at:TIMESTAMP'] },
      { name: 'sms_messages', x: 680, y: 20, kind: 'sec', f: ['PK sms_message_id:INT', 'FK user_id:INT', 'to_last4:CHAR(4)', 'body:VARCHAR(320)', 'status:ENUM simulated|sent|failed', 'created_at:TIMESTAMP'] },
      { name: 'ai_cache', x: 940, y: 600, kind: 'ai', f: ['PK request_hash:CHAR(64)', 'feature / model:VARCHAR', 'response_json:MEDIUMTEXT'] },
    ],
    rels: [
      ['users', 'auth_tokens', ''], ['users', 'login_attempts', '1 : 0..1'], ['users', 'privacy_consents', ''], ['users', 'user_sessions', ''],
      ['users', 'user_activity_logs', ''], ['user_sessions', 'user_activity_logs', ''], ['users', 'audit_logs', 'actor'], ['users', 'ai_requests', ''], ['users', 'push_subscriptions', 'alerts'], ['users', 'saved_searches', ''], ['users', 'sms_messages', 'texts'],
      ['report_images', 'image_embeddings', 'per model'],
    ],
  },
}
