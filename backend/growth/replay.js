// Commands that can repeat a stored answer for the same Idempotency-Key. Each one changes a record.
// A command that only reads never belongs here: its stored answer would outlive the permission.
// The commands of growth/workspace/creates.js must be in this list or keep their own keys.
export const replayed = new Set([
  "store", "list", "edit_listing", "remove_listing", "message",
  "catalog_save", "catalog_archive", "catalog_restore", "catalog_import", "save_product", "unsave_product",
  "lead", "rfq", "rfq_edit", "rfq_cancel", "rfq_invite", "quote", "revise_quote", "quote_confirm", "quote_decline", "quote_reject", "quote_withdraw", "quote_inquiry",
  "accept", "rate", "order_confirm", "order_dispatch", "order_deliver", "order_close", "order_cancel", "order_cancel_answer", "order_problem",
  "thread_start", "thread_send", "save_preferences",
  "crm_save_deal", "crm_move", "crm_save_contact", "crm_save_task", "crm_done_task", "crm_note", "crm_import",
  "campaign", "advance", "ad_creative", "ad_creative_decide", "ad_entry", "ad_result",
  "subscription_change", "subscription_renew", "trial_start", "plan_grant", "plan_grant_end", "plan_enterprise",
  "ticket_open", "ticket_reply", "ticket_answer", "ticket_note", "ticket_assign", "ticket_priority", "ticket_close",
  "approval_request", "approval_decide", "staff_invite", "staff_uninvite", "staff_change_role", "staff_disable", "flag_save",
  "segment_save", "journey_save", "journey_clone", "journey_publish", "journey_pause", "journey_resume", "journey_archive", "follow_up_done", "guidance_preference",
  "closure_request", "closure_withdraw", "closure_decline", "listing_review_ask", "listing_show", "authenticator_reset_ask", "file_upload", "evidence_upload",
]);
