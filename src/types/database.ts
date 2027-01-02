
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "announcement_photos": {
                  Row: {
                    "announcement_id": string,"community_id": string,"created_at": string,"created_by": string | null,"height": number,"id": string,"sort_order": number,"storage_path": string,"thumb_path": string | null,"updated_at": string,"updated_by": string | null,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement_id": string,"community_id": string,"created_at"?: string,"created_by"?: string | null,"height": number,"id"?: string,"sort_order"?: number,"storage_path": string,"thumb_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"width": number
                  }
                  Update: {
                    "announcement_id"?: string,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"height"?: number,"id"?: string,"sort_order"?: number,"storage_path"?: string,"thumb_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcement_photos_announcement_id_fkey"
      columns: ["announcement_id"]
isOneToOne: false
      referencedRelation: "announcements"
      referencedColumns: ["id"]
    }
                  ]
                },"announcement_reads": {
                  Row: {
                    "announcement_id": string,"person_id": string,"read_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement_id": string,"person_id": string,"read_at"?: string
                  }
                  Update: {
                    "announcement_id"?: string,"person_id"?: string,"read_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcement_reads_announcement_id_fkey"
      columns: ["announcement_id"]
isOneToOne: false
      referencedRelation: "announcements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcement_reads_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"announcement_templates": {
                  Row: {
                    "body": string,"community_id": string,"created_at": string,"created_by": string | null,"id": string,"kind": string,"push": boolean,"title": string,"updated_at": string,"updated_by": string | null,"visible_days": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"push"?: boolean,"title": string,"updated_at"?: string,"updated_by"?: string | null,"visible_days"?: number
                  }
                  Update: {
                    "body"?: string,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"push"?: boolean,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"visible_days"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcement_templates_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"announcement_units": {
                  Row: {
                    "announcement_id": string,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement_id": string,"unit_id": string
                  }
                  Update: {
                    "announcement_id"?: string,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcement_units_announcement_id_fkey"
      columns: ["announcement_id"]
isOneToOne: false
      referencedRelation: "announcements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcement_units_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"announcements": {
                  Row: {
                    "all_units": boolean,"author_id": string | null,"author_role": Database["public"]['Enums']["app_role"],"body": string,"community_id": string,"concierge_id": string | null,"created_at": string,"created_by": string | null,"document_bytes": number | null,"document_name": string | null,"document_path": string | null,"edited_at": string | null,"event_on": string | null,"from_time": string | null,"id": string,"kind": string,"published_at": string | null,"push": boolean,"resolved_at": string | null,"title": string,"to_time": string | null,"updated_at": string,"updated_by": string | null,"visible_until": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_units"?: boolean,"author_id"?: string | null,"author_role": Database["public"]['Enums']["app_role"],"body"?: string,"community_id": string,"concierge_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"document_bytes"?: number | null,"document_name"?: string | null,"document_path"?: string | null,"edited_at"?: string | null,"event_on"?: string | null,"from_time"?: string | null,"id"?: string,"kind": string,"published_at"?: string | null,"push"?: boolean,"resolved_at"?: string | null,"title": string,"to_time"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"visible_until": string
                  }
                  Update: {
                    "all_units"?: boolean,"author_id"?: string | null,"author_role"?: Database["public"]['Enums']["app_role"],"body"?: string,"community_id"?: string,"concierge_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"document_bytes"?: number | null,"document_name"?: string | null,"document_path"?: string | null,"edited_at"?: string | null,"event_on"?: string | null,"from_time"?: string | null,"id"?: string,"kind"?: string,"published_at"?: string | null,"push"?: boolean,"resolved_at"?: string | null,"title"?: string,"to_time"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"visible_until"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcements_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcements_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcements_concierge_id_fkey"
      columns: ["concierge_id"]
isOneToOne: false
      referencedRelation: "concierges"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_concierge_id": string | null,"actor_person_id": string | null,"actor_user_id": string | null,"community_id": string | null,"created_at": string,"id": number,"new_data": Json | null,"old_data": Json | null,"record_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_concierge_id"?: string | null,"actor_person_id"?: string | null,"actor_user_id"?: string | null,"community_id"?: string | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"record_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_concierge_id"?: string | null,"actor_person_id"?: string | null,"actor_user_id"?: string | null,"community_id"?: string | null,"created_at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"record_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"blocked_people": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"id": string,"person_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"person_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"person_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocked_people_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "blocked_people_person_id_fkey"
      columns: ["person_id"]
isOneToOne: true
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"certificate_logos": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"height": number,"png": string,"updated_at": string,"updated_by": string | null,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"height": number,"png": string,"updated_at"?: string,"updated_by"?: string | null,"width": number
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"height"?: number,"png"?: string,"updated_at"?: string,"updated_by"?: string | null,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificate_logos_community_id_fkey"
      columns: ["community_id"]
isOneToOne: true
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"certificate_settings": {
                  Row: {
                    "address": string,"commune": string,"community_id": string,"community_rut": string,"company_name": string,"company_rut": string,"created_at": string,"created_by": string | null,"next_folio": number,"representative_name": string,"representative_rut": string,"updated_at": string,"updated_by": string | null,"validity_days": number
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"commune"?: string,"community_id": string,"community_rut"?: string,"company_name"?: string,"company_rut"?: string,"created_at"?: string,"created_by"?: string | null,"next_folio"?: number,"representative_name"?: string,"representative_rut"?: string,"updated_at"?: string,"updated_by"?: string | null,"validity_days"?: number
                  }
                  Update: {
                    "address"?: string,"commune"?: string,"community_id"?: string,"community_rut"?: string,"company_name"?: string,"company_rut"?: string,"created_at"?: string,"created_by"?: string | null,"next_folio"?: number,"representative_name"?: string,"representative_rut"?: string,"updated_at"?: string,"updated_by"?: string | null,"validity_days"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificate_settings_community_id_fkey"
      columns: ["community_id"]
isOneToOne: true
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"certificate_signatures": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"height": number,"png": string,"updated_at": string,"updated_by": string | null,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"height": number,"png": string,"updated_at"?: string,"updated_by"?: string | null,"width": number
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"height"?: number,"png"?: string,"updated_at"?: string,"updated_by"?: string | null,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificate_signatures_community_id_fkey"
      columns: ["community_id"]
isOneToOne: true
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"communities": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"name": string,"time_zone": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id": string,"name": string,"time_zone"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"time_zone"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"community_settings": {
                  Row: {
                    "announcement_retention_months": number,"audit_retention_months": number,"booth_term": string,"certificate_retention_months": number,"cloud_warning_sent": boolean,"community_id": string,"concierge_pin_length": number,"concierge_shift_times": (string)[],"created_at": string,"created_by": string | null,"disabled_toggles": (string)[],"email_from_address": string | null,"email_from_name": string | null,"email_reply_to": string | null,"enabled_toggles": (string)[],"frequent_visitor_retention_months": number,"frequent_visitors_per_unit": number,"inactive_person_retention_months": number,"logbook_retention_months": number,"maintenance_photo_retention_months": number,"notification_retention_months": number,"parcel_admin_alert_days": number,"parcel_reminder_days": number,"parcel_retention_months": number,"parking_booking_window_days": number,"parking_max_active_per_unit": number,"parking_max_hours": number,"parking_slot_minutes": number,"pet_retention_months": number,"plan_toggles": (string)[],"privacy_contact_email": string | null,"privacy_controller_name": string | null,"reservation_retention_months": number,"updated_at": string,"updated_by": string | null,"visitor_retention_months": number,"work_insurance_emergency": string | null,"work_insurance_name": string | null,"work_insurance_phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement_retention_months"?: number,"audit_retention_months"?: number,"booth_term"?: string,"certificate_retention_months"?: number,"cloud_warning_sent"?: boolean,"community_id": string,"concierge_pin_length"?: number,"concierge_shift_times"?: (string)[],"created_at"?: string,"created_by"?: string | null,"disabled_toggles"?: (string)[],"email_from_address"?: string | null,"email_from_name"?: string | null,"email_reply_to"?: string | null,"enabled_toggles"?: (string)[],"frequent_visitor_retention_months"?: number,"frequent_visitors_per_unit"?: number,"inactive_person_retention_months"?: number,"logbook_retention_months"?: number,"maintenance_photo_retention_months"?: number,"notification_retention_months"?: number,"parcel_admin_alert_days"?: number,"parcel_reminder_days"?: number,"parcel_retention_months"?: number,"parking_booking_window_days"?: number,"parking_max_active_per_unit"?: number,"parking_max_hours"?: number,"parking_slot_minutes"?: number,"pet_retention_months"?: number,"plan_toggles"?: (string)[],"privacy_contact_email"?: string | null,"privacy_controller_name"?: string | null,"reservation_retention_months"?: number,"updated_at"?: string,"updated_by"?: string | null,"visitor_retention_months"?: number,"work_insurance_emergency"?: string | null,"work_insurance_name"?: string | null,"work_insurance_phone"?: string | null
                  }
                  Update: {
                    "announcement_retention_months"?: number,"audit_retention_months"?: number,"booth_term"?: string,"certificate_retention_months"?: number,"cloud_warning_sent"?: boolean,"community_id"?: string,"concierge_pin_length"?: number,"concierge_shift_times"?: (string)[],"created_at"?: string,"created_by"?: string | null,"disabled_toggles"?: (string)[],"email_from_address"?: string | null,"email_from_name"?: string | null,"email_reply_to"?: string | null,"enabled_toggles"?: (string)[],"frequent_visitor_retention_months"?: number,"frequent_visitors_per_unit"?: number,"inactive_person_retention_months"?: number,"logbook_retention_months"?: number,"maintenance_photo_retention_months"?: number,"notification_retention_months"?: number,"parcel_admin_alert_days"?: number,"parcel_reminder_days"?: number,"parcel_retention_months"?: number,"parking_booking_window_days"?: number,"parking_max_active_per_unit"?: number,"parking_max_hours"?: number,"parking_slot_minutes"?: number,"pet_retention_months"?: number,"plan_toggles"?: (string)[],"privacy_contact_email"?: string | null,"privacy_controller_name"?: string | null,"reservation_retention_months"?: number,"updated_at"?: string,"updated_by"?: string | null,"visitor_retention_months"?: number,"work_insurance_emergency"?: string | null,"work_insurance_name"?: string | null,"work_insurance_phone"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_settings_community_id_fkey"
      columns: ["community_id"]
isOneToOne: true
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"concierge_passkey_requests": {
                  Row: {
                    "challenge": string,"community_id": string,"completed_at": string | null,"concierge_id": string,"created_at": string,"expires_at": string,"id": string,"person_id": string,"purpose": string,"shift_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge"?: string,"community_id": string,"completed_at"?: string | null,"concierge_id": string,"created_at"?: string,"expires_at"?: string,"id"?: string,"person_id": string,"purpose": string,"shift_id"?: string | null
                  }
                  Update: {
                    "challenge"?: string,"community_id"?: string,"completed_at"?: string | null,"concierge_id"?: string,"created_at"?: string,"expires_at"?: string,"id"?: string,"person_id"?: string,"purpose"?: string,"shift_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "concierge_passkey_requests_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "concierge_passkey_requests_concierge_id_fkey"
      columns: ["concierge_id"]
isOneToOne: false
      referencedRelation: "concierges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "concierge_passkey_requests_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "concierge_passkey_requests_shift_id_fkey"
      columns: ["shift_id"]
isOneToOne: false
      referencedRelation: "concierge_shifts"
      referencedColumns: ["id"]
    }
                  ]
                },"concierge_passkeys": {
                  Row: {
                    "concierge_id": string,"created_at": string,"credential_id": string,"last_used_at": string | null,"public_key": string,"sign_count": number,"transports": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "concierge_id": string,"created_at"?: string,"credential_id": string,"last_used_at"?: string | null,"public_key": string,"sign_count"?: number,"transports"?: (string)[]
                  }
                  Update: {
                    "concierge_id"?: string,"created_at"?: string,"credential_id"?: string,"last_used_at"?: string | null,"public_key"?: string,"sign_count"?: number,"transports"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "concierge_passkeys_concierge_id_fkey"
      columns: ["concierge_id"]
isOneToOne: true
      referencedRelation: "concierges"
      referencedColumns: ["id"]
    }
                  ]
                },"concierge_pins": {
                  Row: {
                    "concierge_id": string,"failed_attempts": number,"locked_until": string | null,"pin_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "concierge_id": string,"failed_attempts"?: number,"locked_until"?: string | null,"pin_hash": string
                  }
                  Update: {
                    "concierge_id"?: string,"failed_attempts"?: number,"locked_until"?: string | null,"pin_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "concierge_pins_concierge_id_fkey"
      columns: ["concierge_id"]
isOneToOne: true
      referencedRelation: "concierges"
      referencedColumns: ["id"]
    }
                  ]
                },"concierge_privacy_reads": {
                  Row: {
                    "community_id": string,"concierge_id": string,"read_at": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"concierge_id": string,"read_at"?: string,"version": string
                  }
                  Update: {
                    "community_id"?: string,"concierge_id"?: string,"read_at"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "concierge_privacy_reads_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "concierge_privacy_reads_concierge_id_fkey"
      columns: ["concierge_id"]
isOneToOne: true
      referencedRelation: "concierges"
      referencedColumns: ["id"]
    }
                  ]
                },"concierge_shifts": {
                  Row: {
                    "community_id": string,"concierge_id": string,"ended_at": string | null,"ends_at": string,"id": string,"person_id": string,"started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"concierge_id": string,"ended_at"?: string | null,"ends_at": string,"id"?: string,"person_id": string,"started_at"?: string
                  }
                  Update: {
                    "community_id"?: string,"concierge_id"?: string,"ended_at"?: string | null,"ends_at"?: string,"id"?: string,"person_id"?: string,"started_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "concierge_shifts_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "concierge_shifts_concierge_id_fkey"
      columns: ["concierge_id"]
isOneToOne: false
      referencedRelation: "concierges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "concierge_shifts_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"concierges": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"first_name": string,"id": string,"kind": string,"last_name": string,"photo_path": string | null,"rut": string,"status": string,"updated_at": string,"updated_by": string | null,"concierge_name": string | null
                  }
                  ComputedFields: "concierge_name"
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"first_name": string,"id"?: string,"kind"?: string,"last_name": string,"photo_path"?: string | null,"rut": string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"first_name"?: string,"id"?: string,"kind"?: string,"last_name"?: string,"photo_path"?: string | null,"rut"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "concierges_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"directory_bank_accounts": {
                  Row: {
                    "account_number": string,"account_type": string,"bank": string,"community_id": string,"created_at": string,"created_by": string | null,"holder": string,"tax_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_number": string,"account_type": string,"bank": string,"community_id": string,"created_at"?: string,"created_by"?: string | null,"holder": string,"tax_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "account_number"?: string,"account_type"?: string,"bank"?: string,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"holder"?: string,"tax_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "directory_bank_accounts_community_id_fkey"
      columns: ["community_id"]
isOneToOne: true
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"directory_contacts": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"email": string | null,"group_id": string,"id": string,"name": string,"phone": string | null,"role_title": string | null,"sort_order": number,"unit_label": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"group_id": string,"id"?: string,"name": string,"phone"?: string | null,"role_title"?: string | null,"sort_order"?: number,"unit_label"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"group_id"?: string,"id"?: string,"name"?: string,"phone"?: string | null,"role_title"?: string | null,"sort_order"?: number,"unit_label"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "directory_contacts_community_id_group_id_fkey"
      columns: ["community_id","group_id"]
isOneToOne: false
      referencedRelation: "directory_groups"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"directory_groups": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"email": string | null,"id": string,"key": string | null,"phone": string | null,"sort_order": number,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"id"?: string,"key"?: string | null,"phone"?: string | null,"sort_order"?: number,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"id"?: string,"key"?: string | null,"phone"?: string | null,"sort_order"?: number,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "directory_groups_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"directory_links": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"label": string,"sort_order": number,"updated_at": string,"updated_by": string | null,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"label": string,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null,"url": string
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"label"?: string,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "directory_links_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"directory_notes": {
                  Row: {
                    "body": string,"community_id": string,"created_at": string,"created_by": string | null,"id": string,"sort_order": number,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"sort_order"?: number,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "body"?: string,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"sort_order"?: number,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "directory_notes_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"downtimes": {
                  Row: {
                    "access_key": string,"community_id": string,"created_at": string,"created_by": string | null,"ends_at": string | null,"id": string,"notice_days": number,"reason": string | null,"reminded_at": string | null,"starts_at": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "access_key"?: string,"community_id": string,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"notice_days"?: number,"reason"?: string | null,"reminded_at"?: string | null,"starts_at": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "access_key"?: string,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"notice_days"?: number,"reason"?: string | null,"reminded_at"?: string | null,"starts_at"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "downtimes_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"expected_parcels": {
                  Row: {
                    "community_id": string,"courier": string,"courier_other": string | null,"created_at": string,"created_by": string | null,"expected_on": string,"id": string,"instruction": string,"letter": boolean,"note": string | null,"person_id": string,"unit_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"courier": string,"courier_other"?: string | null,"created_at"?: string,"created_by"?: string | null,"expected_on": string,"id"?: string,"instruction"?: string,"letter"?: boolean,"note"?: string | null,"person_id": string,"unit_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"courier"?: string,"courier_other"?: string | null,"created_at"?: string,"created_by"?: string | null,"expected_on"?: string,"id"?: string,"instruction"?: string,"letter"?: boolean,"note"?: string | null,"person_id"?: string,"unit_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expected_parcels_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expected_parcels_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "expected_parcels_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"frequent_visitor_plates": {
                  Row: {
                    "approved": boolean,"community_id": string,"created_at": string,"created_by": string | null,"frequent_visitor_id": string,"id": string,"plate": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approved"?: boolean,"community_id": string,"created_at"?: string,"created_by"?: string | null,"frequent_visitor_id": string,"id"?: string,"plate": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "approved"?: boolean,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"frequent_visitor_id"?: string,"id"?: string,"plate"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "frequent_visitor_plates_frequent_visitor_id_fkey"
      columns: ["frequent_visitor_id"]
isOneToOne: false
      referencedRelation: "frequent_visitors"
      referencedColumns: ["id"]
    }
                  ]
                },"frequent_visitors": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"first_name": string,"foreign_id": string | null,"id": string,"last_name": string,"moved_at": string | null,"relation": Database["public"]['Enums']["frequent_visitor_relation"] | null,"removed_at": string | null,"removed_by": string | null,"requested_by": string | null,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"rut": string | null,"status": Database["public"]['Enums']["frequent_visitor_status"],"unit_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"first_name": string,"foreign_id"?: string | null,"id"?: string,"last_name": string,"moved_at"?: string | null,"relation"?: Database["public"]['Enums']["frequent_visitor_relation"] | null,"removed_at"?: string | null,"removed_by"?: string | null,"requested_by"?: string | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"rut"?: string | null,"status"?: Database["public"]['Enums']["frequent_visitor_status"],"unit_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"first_name"?: string,"foreign_id"?: string | null,"id"?: string,"last_name"?: string,"moved_at"?: string | null,"relation"?: Database["public"]['Enums']["frequent_visitor_relation"] | null,"removed_at"?: string | null,"removed_by"?: string | null,"requested_by"?: string | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"rut"?: string | null,"status"?: Database["public"]['Enums']["frequent_visitor_status"],"unit_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "frequent_visitors_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "frequent_visitors_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"indicator_favorites": {
                  Row: {
                    "community_id": string,"created_at": string,"key": string,"person_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"key": string,"person_id": string
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"key"?: string,"person_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "indicator_favorites_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "indicator_favorites_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"indicator_months": {
                  Row: {
                    "community_id": string,"dimension": string,"metric": string,"month": string,"updated_at": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"dimension"?: string,"metric": string,"month": string,"updated_at"?: string,"value": number
                  }
                  Update: {
                    "community_id"?: string,"dimension"?: string,"metric"?: string,"month"?: string,"updated_at"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "indicator_months_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"indicator_unit_sign_ins": {
                  Row: {
                    "community_id": string,"month": string,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"month": string,"unit_id": string
                  }
                  Update: {
                    "community_id"?: string,"month"?: string,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "indicator_unit_sign_ins_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"logbook_entries": {
                  Row: {
                    "activity": string,"author_id": string | null,"author_role": Database["public"]['Enums']["app_role"],"community_id": string,"concierge_id": string | null,"created_at": string,"created_by": string | null,"edited_at": string | null,"id": string,"kind": string,"notes": string,"occurred_at": string,"responded_at": string | null,"responder_id": string | null,"responder_role": Database["public"]['Enums']["app_role"] | null,"response": string | null,"status": string | null,"unit_id": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activity": string,"author_id"?: string | null,"author_role": Database["public"]['Enums']["app_role"],"community_id": string,"concierge_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"edited_at"?: string | null,"id"?: string,"kind": string,"notes"?: string,"occurred_at": string,"responded_at"?: string | null,"responder_id"?: string | null,"responder_role"?: Database["public"]['Enums']["app_role"] | null,"response"?: string | null,"status"?: string | null,"unit_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "activity"?: string,"author_id"?: string | null,"author_role"?: Database["public"]['Enums']["app_role"],"community_id"?: string,"concierge_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"edited_at"?: string | null,"id"?: string,"kind"?: string,"notes"?: string,"occurred_at"?: string,"responded_at"?: string | null,"responder_id"?: string | null,"responder_role"?: Database["public"]['Enums']["app_role"] | null,"response"?: string | null,"status"?: string | null,"unit_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "logbook_entries_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "logbook_entries_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "logbook_entries_concierge_id_fkey"
      columns: ["concierge_id"]
isOneToOne: false
      referencedRelation: "concierges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "logbook_entries_responder_id_fkey"
      columns: ["responder_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "logbook_entries_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"logbook_entry_versions": {
                  Row: {
                    "activity": string,"entry_id": string,"id": string,"notes": string,"replaced_at": string,"unit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activity": string,"entry_id": string,"id"?: string,"notes": string,"replaced_at"?: string,"unit_id"?: string | null
                  }
                  Update: {
                    "activity"?: string,"entry_id"?: string,"id"?: string,"notes"?: string,"replaced_at"?: string,"unit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "logbook_entry_versions_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "logbook_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "logbook_entry_versions_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"logbook_photos": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"entry_id": string,"height": number,"id": string,"sort_order": number,"storage_path": string,"thumb_path": string | null,"updated_at": string,"updated_by": string | null,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"entry_id": string,"height": number,"id"?: string,"sort_order"?: number,"storage_path": string,"thumb_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"width": number
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"entry_id"?: string,"height"?: number,"id"?: string,"sort_order"?: number,"storage_path"?: string,"thumb_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "logbook_photos_entry_id_fkey"
      columns: ["entry_id"]
isOneToOne: false
      referencedRelation: "logbook_entries"
      referencedColumns: ["id"]
    }
                  ]
                },"logbook_phrases": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"id": string,"notes": string,"text": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"notes"?: string,"text": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"notes"?: string,"text"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "logbook_phrases_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_comments": {
                  Row: {
                    "author_id": string | null,"author_name": string | null,"body": string,"community_id": string,"created_at": string,"created_by": string | null,"id": string,"request_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_name"?: string | null,"body": string,"community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"request_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "author_id"?: string | null,"author_name"?: string | null,"body"?: string,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"request_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_comments_community_id_request_id_fkey"
      columns: ["community_id","request_id"]
isOneToOne: false
      referencedRelation: "maintenance_requests"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"maintenance_costs": {
                  Row: {
                    "amount": number | null,"community_id": string,"created_at": string,"created_by": string | null,"provider": string | null,"request_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"community_id": string,"created_at"?: string,"created_by"?: string | null,"provider"?: string | null,"request_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "amount"?: number | null,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"provider"?: string | null,"request_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_costs_community_id_request_id_fkey"
      columns: ["community_id","request_id"]
isOneToOne: false
      referencedRelation: "maintenance_requests"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"maintenance_photos": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"height": number,"id": string,"kind": string,"request_id": string,"sort_order": number,"storage_path": string,"thumb_path": string | null,"updated_at": string,"updated_by": string | null,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"height": number,"id"?: string,"kind"?: string,"request_id": string,"sort_order"?: number,"storage_path": string,"thumb_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"width": number
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"height"?: number,"id"?: string,"kind"?: string,"request_id"?: string,"sort_order"?: number,"storage_path"?: string,"thumb_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_photos_community_id_request_id_fkey"
      columns: ["community_id","request_id"]
isOneToOne: false
      referencedRelation: "maintenance_requests"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"maintenance_requests": {
                  Row: {
                    "assignee": string | null,"category": string,"community_id": string,"confirmed_at": string | null,"confirmed_by_reporter": boolean | null,"created_at": string,"created_by": string | null,"description": string,"id": string,"photos_purged_at": string | null,"priority": Database["public"]['Enums']["maintenance_priority"],"reporter_id": string | null,"resolved_at": string | null,"scope": Database["public"]['Enums']["maintenance_scope"],"started_at": string | null,"status": Database["public"]['Enums']["maintenance_status"],"title": string,"unit_id": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assignee"?: string | null,"category": string,"community_id": string,"confirmed_at"?: string | null,"confirmed_by_reporter"?: boolean | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"photos_purged_at"?: string | null,"priority"?: Database["public"]['Enums']["maintenance_priority"],"reporter_id"?: string | null,"resolved_at"?: string | null,"scope": Database["public"]['Enums']["maintenance_scope"],"started_at"?: string | null,"status"?: Database["public"]['Enums']["maintenance_status"],"title": string,"unit_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "assignee"?: string | null,"category"?: string,"community_id"?: string,"confirmed_at"?: string | null,"confirmed_by_reporter"?: boolean | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"photos_purged_at"?: string | null,"priority"?: Database["public"]['Enums']["maintenance_priority"],"reporter_id"?: string | null,"resolved_at"?: string | null,"scope"?: Database["public"]['Enums']["maintenance_scope"],"started_at"?: string | null,"status"?: Database["public"]['Enums']["maintenance_status"],"title"?: string,"unit_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_requests_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_requests_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "maintenance_requests_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_supports": {
                  Row: {
                    "community_id": string,"created_at": string,"person_id": string,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"person_id": string,"request_id": string
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"person_id"?: string,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_supports_community_id_request_id_fkey"
      columns: ["community_id","request_id"]
isOneToOne: false
      referencedRelation: "maintenance_requests"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "maintenance_supports_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"maintenance_updates": {
                  Row: {
                    "author_id": string | null,"author_name": string | null,"community_id": string,"created_at": string,"created_by": string | null,"id": string,"note": string | null,"request_id": string,"status": Database["public"]['Enums']["maintenance_status"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_name"?: string | null,"community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"request_id": string,"status": Database["public"]['Enums']["maintenance_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "author_id"?: string | null,"author_name"?: string | null,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"request_id"?: string,"status"?: Database["public"]['Enums']["maintenance_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_updates_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "maintenance_updates_community_id_request_id_fkey"
      columns: ["community_id","request_id"]
isOneToOne: false
      referencedRelation: "maintenance_requests"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"notification_settings": {
                  Row: {
                    "community_id": string,"person_id": string,"pets": boolean,"updated_at": string,"wall": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"person_id": string,"pets"?: boolean,"updated_at"?: string,"wall"?: boolean
                  }
                  Update: {
                    "community_id"?: string,"person_id"?: string,"pets"?: boolean,"updated_at"?: string,"wall"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_settings_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_settings_person_id_fkey"
      columns: ["person_id"]
isOneToOne: true
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "community_id": string,"created_at": string,"data": NonNullable<Json>,"id": string,"kind": string,"person_id": string,"read_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"kind": string,"person_id": string,"read_at"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"kind"?: string,"person_id"?: string,"read_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"parcels": {
                  Row: {
                    "admin_alerted_at": string | null,"authorized_foreign_id": string | null,"authorized_name": string | null,"authorized_rut": string | null,"close_note": string | null,"close_reason": string | null,"closed_at": string | null,"community_id": string,"courier": string,"courier_other": string | null,"created_at": string,"created_by": string | null,"delivered_at": string | null,"delivered_concierge_id": string | null,"delivered_to_id": string | null,"delivered_to_name": string | null,"delivery_note": string | null,"description": string | null,"for_holders": boolean,"fragile": boolean,"id": string,"important": boolean,"letter": boolean,"moved_at": string | null,"not_mine_at": string | null,"packages": number,"photo_height": number | null,"photo_path": string | null,"photo_thumb_path": string | null,"photo_width": number | null,"received_at": string,"received_concierge_id": string | null,"recipient_id": string | null,"recipient_name": string,"refrigerated": boolean,"reminded_at": string | null,"status": string,"unit_id": string,"updated_at": string,"updated_by": string | null,"parcel_notice": Json | null,"parcel_recipients": (string)[] | null
                  }
                  ComputedFields: "parcel_notice" | "parcel_recipients"
                  Insert: {
                    "admin_alerted_at"?: string | null,"authorized_foreign_id"?: string | null,"authorized_name"?: string | null,"authorized_rut"?: string | null,"close_note"?: string | null,"close_reason"?: string | null,"closed_at"?: string | null,"community_id": string,"courier": string,"courier_other"?: string | null,"created_at"?: string,"created_by"?: string | null,"delivered_at"?: string | null,"delivered_concierge_id"?: string | null,"delivered_to_id"?: string | null,"delivered_to_name"?: string | null,"delivery_note"?: string | null,"description"?: string | null,"for_holders"?: boolean,"fragile"?: boolean,"id"?: string,"important"?: boolean,"letter"?: boolean,"moved_at"?: string | null,"not_mine_at"?: string | null,"packages"?: number,"photo_height"?: number | null,"photo_path"?: string | null,"photo_thumb_path"?: string | null,"photo_width"?: number | null,"received_at"?: string,"received_concierge_id"?: string | null,"recipient_id"?: string | null,"recipient_name": string,"refrigerated"?: boolean,"reminded_at"?: string | null,"status"?: string,"unit_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "admin_alerted_at"?: string | null,"authorized_foreign_id"?: string | null,"authorized_name"?: string | null,"authorized_rut"?: string | null,"close_note"?: string | null,"close_reason"?: string | null,"closed_at"?: string | null,"community_id"?: string,"courier"?: string,"courier_other"?: string | null,"created_at"?: string,"created_by"?: string | null,"delivered_at"?: string | null,"delivered_concierge_id"?: string | null,"delivered_to_id"?: string | null,"delivered_to_name"?: string | null,"delivery_note"?: string | null,"description"?: string | null,"for_holders"?: boolean,"fragile"?: boolean,"id"?: string,"important"?: boolean,"letter"?: boolean,"moved_at"?: string | null,"not_mine_at"?: string | null,"packages"?: number,"photo_height"?: number | null,"photo_path"?: string | null,"photo_thumb_path"?: string | null,"photo_width"?: number | null,"received_at"?: string,"received_concierge_id"?: string | null,"recipient_id"?: string | null,"recipient_name"?: string,"refrigerated"?: boolean,"reminded_at"?: string | null,"status"?: string,"unit_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "parcels_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "parcels_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "parcels_delivered_concierge_id_fkey"
      columns: ["delivered_concierge_id"]
isOneToOne: false
      referencedRelation: "concierges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "parcels_delivered_to_id_fkey"
      columns: ["delivered_to_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "parcels_received_concierge_id_fkey"
      columns: ["received_concierge_id"]
isOneToOne: false
      referencedRelation: "concierges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "parcels_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"parking_reservations": {
                  Row: {
                    "cancelled_at": string | null,"cancelled_by": string | null,"community_id": string,"counts_toward_limit": boolean,"created_at": string,"created_by": string | null,"ends_at": string,"id": string,"moved_at": string | null,"permit_id": string | null,"person_id": string | null,"spot_id": string,"starts_at": string,"unit_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_at"?: string | null,"cancelled_by"?: string | null,"community_id": string,"counts_toward_limit"?: boolean,"created_at"?: string,"created_by"?: string | null,"ends_at": string,"id"?: string,"moved_at"?: string | null,"permit_id"?: string | null,"person_id"?: string | null,"spot_id": string,"starts_at": string,"unit_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "cancelled_at"?: string | null,"cancelled_by"?: string | null,"community_id"?: string,"counts_toward_limit"?: boolean,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string,"id"?: string,"moved_at"?: string | null,"permit_id"?: string | null,"person_id"?: string | null,"spot_id"?: string,"starts_at"?: string,"unit_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "parking_reservations_community_id_spot_id_fkey"
      columns: ["community_id","spot_id"]
isOneToOne: false
      referencedRelation: "parking_spots"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "parking_reservations_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "parking_reservations_permit_id_fkey"
      columns: ["permit_id"]
isOneToOne: false
      referencedRelation: "parking_work_permits"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "parking_reservations_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"parking_spots": {
                  Row: {
                    "accessible": boolean,"active": boolean,"community_id": string,"created_at": string,"created_by": string | null,"id": string,"inactive_note": string | null,"label": string,"sort_order": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accessible"?: boolean,"active"?: boolean,"community_id": string,"created_at"?: string,"created_by"?: string | null,"id": string,"inactive_note"?: string | null,"label": string,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "accessible"?: boolean,"active"?: boolean,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"inactive_note"?: string | null,"label"?: string,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "parking_spots_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"parking_usage_monthly": {
                  Row: {
                    "community_id": string,"minutes": number,"month": string,"reservations": number,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"minutes"?: number,"month": string,"reservations"?: number,"unit_id": string
                  }
                  Update: {
                    "community_id"?: string,"minutes"?: number,"month"?: string,"reservations"?: number,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "parking_usage_monthly_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"parking_work_permits": {
                  Row: {
                    "close_reason": string | null,"closed_at": string | null,"community_id": string,"created_at": string,"created_by": string | null,"description": string,"ends_on": string,"id": string,"plate": string,"requested_by": string | null,"schedule": string,"spot_id": string,"starts_on": string,"unit_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "close_reason"?: string | null,"closed_at"?: string | null,"community_id": string,"created_at"?: string,"created_by"?: string | null,"description": string,"ends_on": string,"id"?: string,"plate": string,"requested_by"?: string | null,"schedule": string,"spot_id": string,"starts_on": string,"unit_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "close_reason"?: string | null,"closed_at"?: string | null,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string,"ends_on"?: string,"id"?: string,"plate"?: string,"requested_by"?: string | null,"schedule"?: string,"spot_id"?: string,"starts_on"?: string,"unit_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "parking_work_permits_community_id_spot_id_fkey"
      columns: ["community_id","spot_id"]
isOneToOne: false
      referencedRelation: "parking_spots"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "parking_work_permits_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "parking_work_permits_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"people": {
                  Row: {
                    "active": boolean,"auth_user_id": string | null,"committee_form": string | null,"committee_position": string | null,"committee_responsible": boolean,"community_id": string,"created_at": string,"created_by": string | null,"deactivated_at": string | null,"directory_phone": boolean,"email": string | null,"foreign_id": string | null,"full_name": string,"id": string,"phone": string | null,"role": Database["public"]['Enums']["app_role"],"rut": string | null,"updated_at": string,"updated_by": string | null,"can_reset_secure_login": boolean | null
                  }
                  ComputedFields: "can_reset_secure_login"
                  Insert: {
                    "active"?: boolean,"auth_user_id"?: string | null,"committee_form"?: string | null,"committee_position"?: string | null,"committee_responsible"?: boolean,"community_id": string,"created_at"?: string,"created_by"?: string | null,"deactivated_at"?: string | null,"directory_phone"?: boolean,"email"?: string | null,"foreign_id"?: string | null,"full_name": string,"id"?: string,"phone"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"rut"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"auth_user_id"?: string | null,"committee_form"?: string | null,"committee_position"?: string | null,"committee_responsible"?: boolean,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"deactivated_at"?: string | null,"directory_phone"?: boolean,"email"?: string | null,"foreign_id"?: string | null,"full_name"?: string,"id"?: string,"phone"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"rut"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "people_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"pet_notices": {
                  Row: {
                    "closed_at": string | null,"community_id": string,"created_at": string,"created_by": string | null,"id": string,"note": string | null,"on_way_at": string | null,"on_way_name": string | null,"outcome": string | null,"pet_id": string,"reason": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"on_way_at"?: string | null,"on_way_name"?: string | null,"outcome"?: string | null,"pet_id": string,"reason": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "closed_at"?: string | null,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"on_way_at"?: string | null,"on_way_name"?: string | null,"outcome"?: string | null,"pet_id"?: string,"reason"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pet_notices_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pet_notices_pet_id_fkey"
      columns: ["pet_id"]
isOneToOne: false
      referencedRelation: "pets"
      referencedColumns: ["id"]
    }
                  ]
                },"pet_photos": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"height": number,"id": string,"pet_id": string,"sort_order": number,"storage_path": string,"thumb_path": string | null,"updated_at": string,"updated_by": string | null,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"height": number,"id"?: string,"pet_id": string,"sort_order"?: number,"storage_path": string,"thumb_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"width": number
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"height"?: number,"id"?: string,"pet_id"?: string,"sort_order"?: number,"storage_path"?: string,"thumb_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "pet_photos_pet_id_fkey"
      columns: ["pet_id"]
isOneToOne: false
      referencedRelation: "pets"
      referencedColumns: ["id"]
    }
                  ]
                },"pet_reminders": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"id": string,"species": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"species": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"species"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pet_reminders_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"pet_removals": {
                  Row: {
                    "closed_at": string | null,"community_id": string,"created_at": string,"created_by": string | null,"id": string,"note": string | null,"outcome": string | null,"pet_id": string,"reason": string,"reply": string | null,"requested_by": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"outcome"?: string | null,"pet_id": string,"reason": string,"reply"?: string | null,"requested_by": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "closed_at"?: string | null,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"outcome"?: string | null,"pet_id"?: string,"reason"?: string,"reply"?: string | null,"requested_by"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pet_removals_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pet_removals_pet_id_fkey"
      columns: ["pet_id"]
isOneToOne: false
      referencedRelation: "pets"
      referencedColumns: ["id"]
    }
                  ]
                },"pet_reports": {
                  Row: {
                    "closed_at": string | null,"community_id": string,"created_at": string,"created_by": string | null,"id": string,"kind": string,"outcome": string | null,"photo_path": string | null,"photo_thumb_path": string | null,"place": string,"species": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"outcome"?: string | null,"photo_path"?: string | null,"photo_thumb_path"?: string | null,"place": string,"species": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "closed_at"?: string | null,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"outcome"?: string | null,"photo_path"?: string | null,"photo_thumb_path"?: string | null,"place"?: string,"species"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pet_reports_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"pets": {
                  Row: {
                    "active": boolean,"birth_month": string | null,"breed": string | null,"chip": string | null,"color": string | null,"community_id": string,"created_at": string,"created_by": string | null,"deactivated_at": string | null,"id": string,"last_vaccine_on": string | null,"lost_at": string | null,"lost_contact_name": string | null,"lost_contact_phone": string | null,"lost_note": string | null,"managed": boolean,"name": string,"national_registry": boolean | null,"sex": string | null,"size": string | null,"species": string,"species_other": string | null,"unit_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"birth_month"?: string | null,"breed"?: string | null,"chip"?: string | null,"color"?: string | null,"community_id": string,"created_at"?: string,"created_by"?: string | null,"deactivated_at"?: string | null,"id"?: string,"last_vaccine_on"?: string | null,"lost_at"?: string | null,"lost_contact_name"?: string | null,"lost_contact_phone"?: string | null,"lost_note"?: string | null,"managed"?: boolean,"name": string,"national_registry"?: boolean | null,"sex"?: string | null,"size"?: string | null,"species": string,"species_other"?: string | null,"unit_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"birth_month"?: string | null,"breed"?: string | null,"chip"?: string | null,"color"?: string | null,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"deactivated_at"?: string | null,"id"?: string,"last_vaccine_on"?: string | null,"lost_at"?: string | null,"lost_contact_name"?: string | null,"lost_contact_phone"?: string | null,"lost_note"?: string | null,"managed"?: boolean,"name"?: string,"national_registry"?: boolean | null,"sex"?: string | null,"size"?: string | null,"species"?: string,"species_other"?: string | null,"unit_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pets_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pets_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"privacy_notice_reads": {
                  Row: {
                    "community_id": string,"person_id": string,"read_at": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"person_id": string,"read_at"?: string,"version": string
                  }
                  Update: {
                    "community_id"?: string,"person_id"?: string,"read_at"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "privacy_notice_reads_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "privacy_notice_reads_person_id_fkey"
      columns: ["person_id"]
isOneToOne: true
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"community_id": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"person_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"community_id": string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"person_id": string
                  }
                  Update: {
                    "auth"?: string,"community_id"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"person_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_subscriptions_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"residence_certificates": {
                  Row: {
                    "code": string,"community_id": string,"created_at": string,"created_by": string | null,"expires_at": string,"folio": number,"id": string,"issued_at": string,"people": NonNullable<Json>,"purpose": string | null,"requested_by": string | null,"unit_id": string | null,"unit_label": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"community_id": string,"created_at"?: string,"created_by"?: string | null,"expires_at": string,"folio": number,"id"?: string,"issued_at"?: string,"people": NonNullable<Json>,"purpose"?: string | null,"requested_by"?: string | null,"unit_id"?: string | null,"unit_label": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "code"?: string,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"folio"?: number,"id"?: string,"issued_at"?: string,"people"?: NonNullable<Json>,"purpose"?: string | null,"requested_by"?: string | null,"unit_id"?: string | null,"unit_label"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "residence_certificates_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "residence_certificates_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "residence_certificates_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"unit_arrivals": {
                  Row: {
                    "arrived_at": string,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "arrived_at"?: string,"unit_id": string
                  }
                  Update: {
                    "arrived_at"?: string,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "unit_arrivals_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: true
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"unit_members": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"living_since": string | null,"person_id": string,"relation": Database["public"]['Enums']["unit_relation"],"unit_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"living_since"?: string | null,"person_id": string,"relation": Database["public"]['Enums']["unit_relation"],"unit_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"living_since"?: string | null,"person_id"?: string,"relation"?: Database["public"]['Enums']["unit_relation"],"unit_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "unit_members_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "unit_members_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"units": {
                  Row: {
                    "code": string,"community_id": string,"created_at": string,"created_by": string | null,"exterior": boolean,"id": string,"label": string,"ownership_share": number | null,"rented": boolean,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"community_id": string,"created_at"?: string,"created_by"?: string | null,"exterior"?: boolean,"id"?: string,"label": string,"ownership_share"?: number | null,"rented"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "code"?: string,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"exterior"?: boolean,"id"?: string,"label"?: string,"ownership_share"?: number | null,"rented"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "units_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"upcoming_events": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"id": string,"link_url": string | null,"location": string | null,"note": string | null,"starts_at": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"link_url"?: string | null,"location"?: string | null,"note"?: string | null,"starts_at": string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"link_url"?: string | null,"location"?: string | null,"note"?: string | null,"starts_at"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "upcoming_events_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"vehicles": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"id": string,"plate": string,"unit_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"plate": string,"unit_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"plate"?: string,"unit_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicles_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"visitor_entries": {
                  Row: {
                    "community_id": string,"company": string | null,"created_at": string,"created_by": string | null,"description": string | null,"entered_at": string,"entry_concierge_id": string | null,"exit_concierge_id": string | null,"exited_at": string | null,"first_name": string | null,"foreign_id": string | null,"frequent_visitor_id": string | null,"id": string,"kind": Database["public"]['Enums']["visitor_kind"],"last_name": string | null,"notes": string | null,"parking": Database["public"]['Enums']["visitor_parking"],"phone": string | null,"plate": string | null,"reservation_id": string | null,"rut": string | null,"spot_id": string | null,"unidentified": boolean,"unit_id": string,"updated_at": string,"updated_by": string | null,"visitor_pass_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"company"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"entered_at"?: string,"entry_concierge_id"?: string | null,"exit_concierge_id"?: string | null,"exited_at"?: string | null,"first_name"?: string | null,"foreign_id"?: string | null,"frequent_visitor_id"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["visitor_kind"],"last_name"?: string | null,"notes"?: string | null,"parking": Database["public"]['Enums']["visitor_parking"],"phone"?: string | null,"plate"?: string | null,"reservation_id"?: string | null,"rut"?: string | null,"spot_id"?: string | null,"unidentified"?: boolean,"unit_id": string,"updated_at"?: string,"updated_by"?: string | null,"visitor_pass_id"?: string | null
                  }
                  Update: {
                    "community_id"?: string,"company"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"entered_at"?: string,"entry_concierge_id"?: string | null,"exit_concierge_id"?: string | null,"exited_at"?: string | null,"first_name"?: string | null,"foreign_id"?: string | null,"frequent_visitor_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["visitor_kind"],"last_name"?: string | null,"notes"?: string | null,"parking"?: Database["public"]['Enums']["visitor_parking"],"phone"?: string | null,"plate"?: string | null,"reservation_id"?: string | null,"rut"?: string | null,"spot_id"?: string | null,"unidentified"?: boolean,"unit_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"visitor_pass_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "visitor_entries_community_id_spot_id_fkey"
      columns: ["community_id","spot_id"]
isOneToOne: false
      referencedRelation: "parking_spots"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "visitor_entries_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "visitor_entries_entry_concierge_id_fkey"
      columns: ["entry_concierge_id"]
isOneToOne: false
      referencedRelation: "concierges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visitor_entries_exit_concierge_id_fkey"
      columns: ["exit_concierge_id"]
isOneToOne: false
      referencedRelation: "concierges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visitor_entries_frequent_visitor_id_fkey"
      columns: ["frequent_visitor_id"]
isOneToOne: false
      referencedRelation: "frequent_visitors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visitor_entries_reservation_id_fkey"
      columns: ["reservation_id"]
isOneToOne: false
      referencedRelation: "parking_reservations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visitor_entries_visitor_pass_id_fkey"
      columns: ["visitor_pass_id"]
isOneToOne: false
      referencedRelation: "visitor_passes"
      referencedColumns: ["id"]
    }
                  ]
                },"visitor_passes": {
                  Row: {
                    "authorized_by": string | null,"cancelled_at": string | null,"community_id": string,"company": string | null,"created_at": string,"created_by": string | null,"extra_plates": (string)[],"first_name": string,"foreign_id": string | null,"id": string,"last_name": string,"moved_at": string | null,"phone": string | null,"plate": string | null,"rut": string | null,"skip_call": boolean,"unit_id": string,"updated_at": string,"updated_by": string | null,"used_at": string | null,"visit_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "authorized_by"?: string | null,"cancelled_at"?: string | null,"community_id": string,"company"?: string | null,"created_at"?: string,"created_by"?: string | null,"extra_plates"?: (string)[],"first_name": string,"foreign_id"?: string | null,"id"?: string,"last_name": string,"moved_at"?: string | null,"phone"?: string | null,"plate"?: string | null,"rut"?: string | null,"skip_call"?: boolean,"unit_id": string,"updated_at"?: string,"updated_by"?: string | null,"used_at"?: string | null,"visit_on": string
                  }
                  Update: {
                    "authorized_by"?: string | null,"cancelled_at"?: string | null,"community_id"?: string,"company"?: string | null,"created_at"?: string,"created_by"?: string | null,"extra_plates"?: (string)[],"first_name"?: string,"foreign_id"?: string | null,"id"?: string,"last_name"?: string,"moved_at"?: string | null,"phone"?: string | null,"plate"?: string | null,"rut"?: string | null,"skip_call"?: boolean,"unit_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"used_at"?: string | null,"visit_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visitor_passes_authorized_by_fkey"
      columns: ["authorized_by"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visitor_passes_community_id_unit_id_fkey"
      columns: ["community_id","unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"wall_comments": {
                  Row: {
                    "author_id": string | null,"author_name": string,"author_role": Database["public"]['Enums']["app_role"],"author_unit_id": string | null,"author_unit_label": string | null,"body": string,"community_id": string,"created_at": string,"created_by": string | null,"id": string,"post_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_name": string,"author_role": Database["public"]['Enums']["app_role"],"author_unit_id"?: string | null,"author_unit_label"?: string | null,"body": string,"community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"post_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "author_id"?: string | null,"author_name"?: string,"author_role"?: Database["public"]['Enums']["app_role"],"author_unit_id"?: string | null,"author_unit_label"?: string | null,"body"?: string,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"post_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "wall_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wall_comments_author_unit_id_fkey"
      columns: ["author_unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wall_comments_community_id_post_id_fkey"
      columns: ["community_id","post_id"]
isOneToOne: false
      referencedRelation: "wall_posts"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"wall_likes": {
                  Row: {
                    "community_id": string,"created_at": string,"person_id": string,"post_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"person_id": string,"post_id": string
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"person_id"?: string,"post_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wall_likes_community_id_post_id_fkey"
      columns: ["community_id","post_id"]
isOneToOne: false
      referencedRelation: "wall_posts"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "wall_likes_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"wall_photos": {
                  Row: {
                    "community_id": string,"created_at": string,"created_by": string | null,"height": number,"id": string,"post_id": string,"sort_order": number,"storage_path": string,"thumb_path": string | null,"updated_at": string,"updated_by": string | null,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"created_at"?: string,"created_by"?: string | null,"height": number,"id"?: string,"post_id": string,"sort_order"?: number,"storage_path": string,"thumb_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"width": number
                  }
                  Update: {
                    "community_id"?: string,"created_at"?: string,"created_by"?: string | null,"height"?: number,"id"?: string,"post_id"?: string,"sort_order"?: number,"storage_path"?: string,"thumb_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "wall_photos_community_id_post_id_fkey"
      columns: ["community_id","post_id"]
isOneToOne: false
      referencedRelation: "wall_posts"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"wall_posts": {
                  Row: {
                    "author_id": string | null,"author_name": string,"author_role": Database["public"]['Enums']["app_role"],"author_unit_id": string | null,"author_unit_label": string | null,"body": string,"community_id": string,"created_at": string,"created_by": string | null,"id": string,"notify": boolean,"published_at": string | null,"tag_id": string | null,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_name": string,"author_role": Database["public"]['Enums']["app_role"],"author_unit_id"?: string | null,"author_unit_label"?: string | null,"body"?: string,"community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"notify"?: boolean,"published_at"?: string | null,"tag_id"?: string | null,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "author_id"?: string | null,"author_name"?: string,"author_role"?: Database["public"]['Enums']["app_role"],"author_unit_id"?: string | null,"author_unit_label"?: string | null,"body"?: string,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"notify"?: boolean,"published_at"?: string | null,"tag_id"?: string | null,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "wall_posts_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wall_posts_author_unit_id_fkey"
      columns: ["author_unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wall_posts_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wall_posts_community_id_tag_id_fkey"
      columns: ["community_id","tag_id"]
isOneToOne: false
      referencedRelation: "wall_tags"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"wall_tags": {
                  Row: {
                    "active": boolean,"community_id": string,"created_at": string,"created_by": string | null,"id": string,"name": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"community_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"community_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "wall_tags_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "actor_is_administration":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"add_frequent_visitor_plate":
{ Args: { "p_id": string,"p_plate": string }; Returns: undefined
                           },
"add_logbook_entry":
{ Args: { "p_activity": string,"p_kind": string,"p_notes": string,"p_occurred_at": string,"p_unit_id": string }; Returns: string
                           },
"add_work_permit_slots":
{ Args: { "p_from": string,"p_id": string }; Returns: number
                           },
"administration_people":
{ Args: { "p_community": string }; Returns: (string)[]
                           },
"alert_unclaimed_parcels":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"announcement_read_counts":
{ Args: { "p_ids": (string)[] }; Returns: {
              "announcement_id": string,"read_units": number,"total_units": number
            }[]
                           },
"announcement_readers":
{ Args: { "p_id": string }; Returns: {
              "person_name": string,"read_at": string,"unit_label": string
            }[]
                           },
"answer_logbook_complaint":
{ Args: { "p_close": boolean,"p_id": string,"p_response": string }; Returns: undefined
                           },
"answer_pet_notice":
{ Args: { "p_answer": string,"p_id": string }; Returns: undefined
                           },
"assert_can_manage_concierges":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"assert_concierge_booth":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"assert_parcel_staff":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"authorize_parcel":
{ Args: { "p_foreign_id": string,"p_id": string,"p_name": string,"p_rut": string }; Returns: undefined
                           },
"can_answer_logbook":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_edit_directory_basics":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_manage_announcement_templates":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_manage_concierges":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_manage_maintenance":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_moderate_wall":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_publish_announcements":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_publish_wall":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_read_logbook":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_report_for_any_unit":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_reset_secure_login":
{ Args: { "p_person": Omit<Database["public"]['Tables']["people"]['Row'], Database["public"]['Tables']["people"]['ComputedFields']> }; Returns: boolean
                           },
"can_see_certificate":
{ Args: { "p_issued_at": string,"p_requested_by": string,"p_unit_id": string }; Returns: boolean
                           },
"can_see_concierge_file":
{ Args: { "p_name": string }; Returns: boolean
                           },
"can_see_maintenance":
{ Args: { "p_community": string,"p_reporter_id": string,"p_scope": Database["public"]['Enums']["maintenance_scope"],"p_unit_id": string }; Returns: boolean
                           },
"can_view_indicator":
{ Args: { "p_metric": string }; Returns: boolean
                           },
"can_view_pets":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_write_logbook":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"cancel_downtime":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"cancel_parking_reservation":
{ Args: { "p_id": string }; Returns: boolean
                           },
"cancel_visitor_pass":
{ Args: { "p_id": string }; Returns: undefined
                           },
"cancel_visitor_passes_of":
{ Args: { "p_person_id": string,"p_unit_id": string }; Returns: undefined
                           },
"certificate_logo_preview":
{ Args: Record<PropertyKey, never>; Returns: {
              "height": number,"png_base64": string,"updated_at": string,"width": number
            }[]
                           },
"certificate_pdf_enabled":
{ Args: { "p_community": string }; Returns: boolean
                           },
"certificate_signature_preview":
{ Args: Record<PropertyKey, never>; Returns: {
              "height": number,"png_base64": string,"updated_at": string,"width": number
            }[]
                           },
"change_maintenance_status":
{ Args: { "p_amount"?: number,"p_assignee"?: string,"p_id": string,"p_note"?: string,"p_provider"?: string,"p_status": Database["public"]['Enums']["maintenance_status"] }; Returns: undefined
                           },
"check_cloud_usage":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"check_frequent_visitor_limit":
{ Args: { "p_adding": number,"p_unit_id": string }; Returns: undefined
                           },
"check_logbook_unit":
{ Args: { "p_kind": string,"p_unit_id": string }; Returns: undefined
                           },
"clear_empty_unit":
{ Args: { "p_unit_id": string }; Returns: undefined
                           },
"clear_owner_household":
{ Args: { "p_unit_id": string }; Returns: undefined
                           },
"close_booth_shifts":
{ Args: { "p_person_id": string }; Returns: undefined
                           },
"close_parcel":
{ Args: { "p_id": string,"p_note"?: string,"p_reason": string }; Returns: undefined
                           },
"close_pet_notice":
{ Args: { "p_id": string }; Returns: undefined
                           },
"close_pet_report":
{ Args: { "p_id": string,"p_outcome": string }; Returns: undefined
                           },
"close_work_permit":
{ Args: { "p_id": string,"p_reason"?: string }; Returns: undefined
                           },
"close_work_permits_of":
{ Args: { "p_person_id": string,"p_unit_id": string }; Returns: undefined
                           },
"cloud_usage":
{ Args: Record<PropertyKey, never>; Returns: {
              "announcements_bytes": number,"concierges_bytes": number,"database_bytes": number,"logbook_bytes": number,"maintenance_bytes": number,"parcels_bytes": number,"pets_bytes": number,"wall_bytes": number
            }[]
                           },
"committee_can":
{ Args: { "p_key": string }; Returns: boolean
                           },
"committee_directory":
{ Args: Record<PropertyKey, never>; Returns: {
              "committee_form": string,"committee_position": string,"name": string,"person_id": string,"phone": string,"unit_label": string
            }[]
                           },
"committee_edits_vehicles":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"community_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"complete_concierge_passkey_registration":
{ Args: { "p_credential_id": string,"p_id": string,"p_public_key": string,"p_sign_count": number,"p_transports": (string)[] }; Returns: undefined
                           },
"complete_concierge_passkey_verification":
{ Args: { "p_credential_id": string,"p_id": string,"p_sign_count": number }; Returns: Json
                           },
"concierge_fingerprint_enabled":
{ Args: { "p_community": string }; Returns: boolean
                           },
"concierge_name":
{ Args: { "c": Omit<Database["public"]['Tables']["concierges"]['Row'], Database["public"]['Tables']["concierges"]['ComputedFields']> }; Returns: string
                           },
"concierge_names":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"name": string
            }[]
                           },
"concierge_passkey_request":
{ Args: { "p_id": string }; Returns: Json
                           },
"concierge_passkey_request_status":
{ Args: { "p_id": string }; Returns: Json
                           },
"concierge_photo_path":
{ Args: { "p_id": string }; Returns: string
                           },
"concierge_roster":
{ Args: Record<PropertyKey, never>; Returns: {
              "has_passkey": boolean,"has_pin": boolean,"id": string,"locked_until": string,"name": string,"pending": boolean,"privacy_version": string
            }[]
                           },
"concierge_shift_enabled":
{ Args: { "p_community": string }; Returns: boolean
                           },
"concierge_shift_history":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "concierge_id": string,"ended_at": string,"ends_at": string,"first_name": string,"id": string,"kind": string,"last_name": string,"started_at": string
            }[]
                           },
"concierges_on_duty":
{ Args: Record<PropertyKey, never>; Returns: {
              "first_name": string,"id": string,"kind": string,"on_duty_until": string,"photo_path": string
            }[]
                           },
"confirm_maintenance":
{ Args: { "p_id": string,"p_note"?: string,"p_ok": boolean }; Returns: undefined
                           },
"contact_change_concierge_emails":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"correct_logbook_entry":
{ Args: { "p_activity": string,"p_id": string,"p_notes": string,"p_unit_id": string }; Returns: undefined
                           },
"correct_parcel":
{ Args: { "p_id": string,"p_recipient_id": string,"p_recipient_name": string,"p_unit_id": string }; Returns: undefined
                           },
"create_announcement":
{ Args: { "p_body": string,"p_event_on": string,"p_from_time": string,"p_kind": string,"p_push": boolean,"p_title": string,"p_to_time": string,"p_unit_ids": (string)[],"p_visible_until": string }; Returns: string
                           },
"create_concierge":
{ Args: { "p_first_name": string,"p_kind"?: string,"p_last_name": string,"p_rut": string }; Returns: string
                           },
"create_concierge_passkey_request":
{ Args: { "p_concierge_id": string,"p_purpose": string }; Returns: Json
                           },
"create_visitor_pass":
{ Args: { "p_company"?: string,"p_extra_plates"?: (string)[],"p_first_name": string,"p_foreign_id": string,"p_last_name": string,"p_phone"?: string,"p_plate": string,"p_rut": string,"p_skip_call": boolean,"p_unit_id": string,"p_visit_on": string }; Returns: string
                           },
"create_work_permit":
{ Args: { "p_description": string,"p_ends_on": string,"p_plate": string,"p_schedule": string,"p_spot_id": string,"p_starts_on": string,"p_unit_id": string }; Returns: string
                           },
"current_community_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"current_concierge_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"current_concierge_shift":
{ Args: Record<PropertyKey, never>; Returns: {
              "concierge_id": string,"ends_at": string,"id": string,"name": string,"pending": boolean,"privacy_version": string
            }[]
                           },
"current_concierge_shift_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"current_downtime":
{ Args: { "p_community": string }; Returns: {
              "access_key": string,
"community_id": string,
"created_at": string,
"created_by": string | null,
"ends_at": string | null,
"id": string,
"notice_days": number,
"reason": string | null,
"reminded_at": string | null,
"starts_at": string,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "downtimes"
        isOneToOne: true
        isSetofReturn: false
      } },
"current_person_absent":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"current_person_blocked":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"current_person_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"current_unit_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"current_unit_returns":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"delete_push_subscription":
{ Args: { "p_id": string }; Returns: undefined
                           },
"deliver_parcel":
{ Args: { "p_id": string,"p_person_id"?: string }; Returns: undefined
                           },
"downtime_key_valid":
{ Args: { "p_community": string,"p_key": string }; Returns: boolean
                           },
"downtime_recipients":
{ Args: { "p_community": string }; Returns: (string)[]
                           },
"drop_parcel_reminders":
{ Args: { "p_id": string }; Returns: undefined
                           },
"edit_own_maintenance":
{ Args: { "p_category": string,"p_description": string,"p_id": string,"p_priority": Database["public"]['Enums']["maintenance_priority"],"p_title": string }; Returns: undefined
                           },
"editable_announcement":
{ Args: { "p_id": string }; Returns: {
              "all_units": boolean,
"author_id": string | null,
"author_role": Database["public"]['Enums']["app_role"],
"body": string,
"community_id": string,
"concierge_id": string | null,
"created_at": string,
"created_by": string | null,
"document_bytes": number | null,
"document_name": string | null,
"document_path": string | null,
"edited_at": string | null,
"event_on": string | null,
"from_time": string | null,
"id": string,
"kind": string,
"published_at": string | null,
"push": boolean,
"resolved_at": string | null,
"title": string,
"to_time": string | null,
"updated_at": string,
"updated_by": string | null,
"visible_until": string
            }
                          SetofOptions: {
        from: "*"
        to: "announcements"
        isOneToOne: true
        isSetofReturn: false
      } },
"end_concierge_shift":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"end_downtime":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"expire_pet_notices":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"expire_pet_reports":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"expired_maintenance_photos":
{ Args: { "p_limit"?: number }; Returns: {
              "id": string,"storage_path": string,"thumb_path": string
            }[]
                           },
"extend_visitor_stay":
{ Args: { "p_id": string,"p_note"?: string,"p_until": string }; Returns: boolean
                           },
"extend_work_permit":
{ Args: { "p_id": string,"p_until": string }; Returns: undefined
                           },
"first_concierge_shift_at":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"forget_maintenance_photos":
{ Args: { "p_ids": (string)[] }; Returns: number
                           },
"forget_push_subscriptions":
{ Args: { "p_endpoints": (string)[] }; Returns: number
                           },
"frequent_visitor_actor":
{ Args: { "p_unit_id": string }; Returns: string
                           },
"frequent_visitor_max_plates":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"has_any_role":
{ Args: { "roles": (Database["public"]['Enums']["app_role"])[] }; Returns: boolean
                           },
"hook_before_user_created":
{ Args: { "event": Json }; Returns: Json
                           },
"household_since":
{ Args: { "p_person_id": string,"p_relation": Database["public"]['Enums']["unit_relation"],"p_unit_id": string }; Returns: string
                           },
"indicator_concierges":
{ Args: Record<PropertyKey, never>; Returns: {
              "concierge_id": string,"first_name": string,"last_name": string,"minutes": number,"month": string,"shifts": number
            }[]
                           },
"indicator_detail_from":
{ Args: Record<PropertyKey, never>; Returns: {
              "area": string,"from_month": string
            }[]
                           },
"indicator_intact_from":
{ Args: { "p_months": number,"p_time_zone": string }; Returns: string
                           },
"indicator_mine":
{ Args: { "p_unit_id"?: string }; Returns: {
              "metric": string,"month": string,"value": number
            }[]
                           },
"indicator_snapshot":
{ Args: Record<PropertyKey, never>; Returns: {
              "dimension": string,"metric": string,"value": number
            }[]
                           },
"indicator_units":
{ Args: { "p_months"?: number }; Returns: {
              "metric": string,"month": string,"unit_id": string,"value": number
            }[]
                           },
"indicators":
{ Args: { "p_months"?: number }; Returns: {
              "dimension": string,"metric": string,"month": string,"value": number
            }[]
                           },
"is_maintenance_reporter":
{ Args: { "p_request_id": string }; Returns: boolean
                           },
"is_own_pet_removal":
{ Args: { "p_pet_id": string,"p_requester": string }; Returns: boolean
                           },
"is_push_kind":
{ Args: { "p_kind": string }; Returns: boolean
                           },
"is_unit_holder":
{ Args: { "p_unit_id": string }; Returns: boolean
                           },
"is_unit_member":
{ Args: { "p_unit_id": string }; Returns: boolean
                           },
"issue_residence_certificate":
{ Args: { "p_person_ids": (string)[],"p_purpose": string,"p_unit_id": string }; Returns: {
              "address": string,"code": string,"commune": string,"community_name": string,"community_rut": string,"company_name": string,"company_rut": string,"expires_at": string,"folio": number,"id": string,"issued_at": string,"logo_base64": string,"logo_height": number,"logo_width": number,"people": Json,"representative_name": string,"representative_rut": string,"signature_base64": string,"signature_height": number,"signature_width": number,"unit_label": string,"validity_days": number
            }[]
                           },
"leave_unit":
{ Args: { "p_person_id": string,"p_pet_ids"?: (string)[],"p_unit_id": string,"p_vehicle_ids"?: (string)[] }; Returns: undefined
                           },
"list_concierges":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"first_name": string,"has_passkey": boolean,"has_pin": boolean,"id": string,"kind": string,"last_name": string,"locked_until": string,"photo_path": string,"rut": string,"status": string
            }[]
                           },
"lives_elsewhere":
{ Args: { "p_person_id": string }; Returns: boolean
                           },
"lives_in_unit":
{ Args: { "p_relation": Database["public"]['Enums']["unit_relation"],"p_unit_id": string }; Returns: boolean
                           },
"local_month":
{ Args: { "p_at": string,"p_time_zone": string }; Returns: string
                           },
"logbook_enabled":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"logbook_readers":
{ Args: { "p_community": string }; Returns: (string)[]
                           },
"login_passkey_enabled":
{ Args: { "p_community_id": string }; Returns: boolean
                           },
"maintenance_alert_emails":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"maintenance_comment_authors":
{ Args: { "p_request_id": string }; Returns: {
              "author_id": string,"by_reporter": boolean,"comment_id": string
            }[]
                           },
"maintenance_reporter":
{ Args: { "p_id": string }; Returns: {
              "email": string,"name": string
            }[]
                           },
"maintenance_viewer_info":
{ Args: { "p_ids": (string)[] }; Returns: {
              "reporter_id": string,"request_id": string,"support_count": number,"supported_by_me": boolean
            }[]
                           },
"mark_announcement_read":
{ Args: { "p_id": string }; Returns: undefined
                           },
"mark_pet_found":
{ Args: { "p_id": string }; Returns: undefined
                           },
"move_belongings":
{ Args: { "p_from_unit": string,"p_person_id": string,"p_pet_ids": (string)[],"p_to_unit": string,"p_vehicle_ids": (string)[] }; Returns: undefined
                           },
"move_directory_contact":
{ Args: { "p_id": string,"p_offset": number }; Returns: undefined
                           },
"move_person":
{ Args: { "p_from_unit": string,"p_person_id": string,"p_pet_ids"?: (string)[],"p_relation"?: Database["public"]['Enums']["unit_relation"],"p_to_unit": string,"p_vehicle_ids"?: (string)[] }; Returns: undefined
                           },
"next_shift_change":
{ Args: { "p_community": string }; Returns: string
                           },
"note_parcel_delivery":
{ Args: { "p_id": string,"p_note": string }; Returns: undefined
                           },
"notify_audience":
{ Args: { "p_community": string,"p_data": Json,"p_kind": string,"p_people": (string)[] }; Returns: undefined
                           },
"notify_contact_change":
{ Args: { "p_change": string,"p_community": string,"p_person": string,"p_unit": string,"p_value": string }; Returns: undefined
                           },
"notify_people":
{ Args: { "p_community": string,"p_data": Json,"p_kind": string,"p_people": (string)[] }; Returns: undefined
                           },
"open_concierge_passkey_request":
{ Args: { "p_id": string,"p_purpose": string }; Returns: {
              "challenge": string,
"community_id": string,
"completed_at": string | null,
"concierge_id": string,
"created_at": string,
"expires_at": string,
"id": string,
"person_id": string,
"purpose": string,
"shift_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "concierge_passkey_requests"
        isOneToOne: true
        isSetofReturn: false
      } },
"open_concierge_shift":
{ Args: { "p_concierge_id": string }; Returns: string
                           },
"orphan_photo_files":
{ Args: { "p_limit"?: number }; Returns: {
              "bucket_id": string,"name": string
            }[]
                           },
"own_pending_parcel":
{ Args: { "p_id": string }; Returns: {
              "admin_alerted_at": string | null,
"authorized_foreign_id": string | null,
"authorized_name": string | null,
"authorized_rut": string | null,
"close_note": string | null,
"close_reason": string | null,
"closed_at": string | null,
"community_id": string,
"courier": string,
"courier_other": string | null,
"created_at": string,
"created_by": string | null,
"delivered_at": string | null,
"delivered_concierge_id": string | null,
"delivered_to_id": string | null,
"delivered_to_name": string | null,
"delivery_note": string | null,
"description": string | null,
"for_holders": boolean,
"fragile": boolean,
"id": string,
"important": boolean,
"letter": boolean,
"moved_at": string | null,
"not_mine_at": string | null,
"packages": number,
"photo_height": number | null,
"photo_path": string | null,
"photo_thumb_path": string | null,
"photo_width": number | null,
"received_at": string,
"received_concierge_id": string | null,
"recipient_id": string | null,
"recipient_name": string,
"refrigerated": boolean,
"reminded_at": string | null,
"status": string,
"unit_id": string,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "parcels"
        isOneToOne: true
        isSetofReturn: false
      } },
"parcel_notice":
{ Args: { "p": Omit<Database["public"]['Tables']["parcels"]['Row'], Database["public"]['Tables']["parcels"]['ComputedFields']> }; Returns: Json
                           },
"parcel_recipient_name":
{ Args: { "p_recipient_id": string,"p_recipient_name": string,"p_unit_id": string }; Returns: string
                           },
"parcel_recipients":
{ Args: { "p": Omit<Database["public"]['Tables']["parcels"]['Row'], Database["public"]['Tables']["parcels"]['ComputedFields']> }; Returns: (string)[]
                           },
"parking_busy_slots":
{ Args: { "p_from": string }; Returns: {
              "ends_at": string,"spot_id": string,"starts_at": string
            }[]
                           },
"pending_parcel":
{ Args: { "p_id": string }; Returns: {
              "admin_alerted_at": string | null,
"authorized_foreign_id": string | null,
"authorized_name": string | null,
"authorized_rut": string | null,
"close_note": string | null,
"close_reason": string | null,
"closed_at": string | null,
"community_id": string,
"courier": string,
"courier_other": string | null,
"created_at": string,
"created_by": string | null,
"delivered_at": string | null,
"delivered_concierge_id": string | null,
"delivered_to_id": string | null,
"delivered_to_name": string | null,
"delivery_note": string | null,
"description": string | null,
"for_holders": boolean,
"fragile": boolean,
"id": string,
"important": boolean,
"letter": boolean,
"moved_at": string | null,
"not_mine_at": string | null,
"packages": number,
"photo_height": number | null,
"photo_path": string | null,
"photo_thumb_path": string | null,
"photo_width": number | null,
"received_at": string,
"received_concierge_id": string | null,
"recipient_id": string | null,
"recipient_name": string,
"refrigerated": boolean,
"reminded_at": string | null,
"status": string,
"unit_id": string,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "parcels"
        isOneToOne: true
        isSetofReturn: false
      } },
"people_last_sign_in":
{ Args: Record<PropertyKey, never>; Returns: {
              "last_sign_in_at": string,"person_id": string
            }[]
                           },
"people_with_secure_login":
{ Args: Record<PropertyKey, never>; Returns: {
              "passkeys": number,"person_id": string,"totp": boolean
            }[]
                           },
"pet_holders":
{ Args: { "p_unit_id": string }; Returns: (string)[]
                           },
"plan_keys":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"privacy_notice_summary":
{ Args: { "p_version": string }; Returns: {
              "concierge_read_count": number,"concierge_total": number,"read_count": number,"total": number
            }[]
                           },
"public_downtime":
{ Args: { "p_community": string }; Returns: {
              "ends_at": string,"id": string,"notice_days": number,"reason": string,"starts_at": string
            }[]
                           },
"public_privacy_notice":
{ Args: { "p_community": string }; Returns: {
              "announcement_months": number,"audit_months": number,"certificate_months": number,"contact_email": string,"controller_name": string,"frequent_visitor_months": number,"inactive_person_months": number,"logbook_months": number,"maintenance_photo_months": number,"notification_months": number,"parcel_months": number,"pet_months": number,"reservation_months": number,"visitor_months": number
            }[]
                           },
"publish_announcement":
{ Args: { "p_id": string }; Returns: undefined
                           },
"purge_inactive_people":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_announcements":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_audit_log":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_certificates":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_concierge_data":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_frequent_visitors":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_logbook":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_notifications":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_parcels":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_parking_reservations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_pet_notices":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_pet_reports":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_pets":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_visitor_entries":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_old_visitor_passes":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"push_deliveries":
{ Args: { "p_ids": (string)[] }; Returns: {
              "auth": string,"booth_term": string,"endpoint": string,"kind": string,"letter": boolean,"named": boolean,"notification_id": string,"p256dh": string
            }[]
                           },
"read_concierge_privacy_notice":
{ Args: { "p_version": string }; Returns: undefined
                           },
"read_privacy_notice":
{ Args: { "p_version": string }; Returns: undefined
                           },
"recent_pet_reports":
{ Args: Record<PropertyKey, never>; Returns: {
              "kind": string,"species": string
            }[]
                           },
"refresh_all_indicators":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"refresh_indicators":
{ Args: { "p_all"?: boolean,"p_community_id": string }; Returns: undefined
                           },
"refuse_expected_parcel":
{ Args: { "p_expected_id": string }; Returns: undefined
                           },
"register_concierge_replacement":
{ Args: { "p_first_name": string,"p_last_name": string,"p_pin": string,"p_rut": string }; Returns: Json
                           },
"register_parcel":
{ Args: { "p_courier": string,"p_courier_other": string,"p_description": string,"p_expected_id"?: string,"p_fragile": boolean,"p_letter"?: boolean,"p_packages": number,"p_recipient_id": string,"p_recipient_name": string,"p_refrigerated": boolean,"p_unit_id": string }; Returns: string
                           },
"register_visitor_exit":
{ Args: { "p_id": string }; Returns: boolean
                           },
"reject_parcel":
{ Args: { "p_id": string }; Returns: undefined
                           },
"release_work_permit_slots":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remind_downtimes":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"remind_parcels":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"remove_concierge_passkey":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_frequent_visitor":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_frequent_visitor_plate":
{ Args: { "p_plate_id": string }; Returns: undefined
                           },
"remove_frequent_visitors_of":
{ Args: { "p_person_id": string,"p_unit_id": string }; Returns: undefined
                           },
"reorder_wall_photos":
{ Args: { "p_photo_ids": (string)[],"p_post_id": string }; Returns: undefined
                           },
"report_lost_pet":
{ Args: { "p_id": string,"p_note"?: string }; Returns: undefined
                           },
"report_pet":
{ Args: { "p_kind": string,"p_photo_path"?: string,"p_photo_thumb_path"?: string,"p_place": string,"p_species": string }; Returns: string
                           },
"request_frequent_visitor":
{ Args: { "p_first_name": string,"p_foreign_id": string,"p_last_name": string,"p_plates"?: (string)[],"p_relation"?: Database["public"]['Enums']["frequent_visitor_relation"],"p_rut": string,"p_unit_id": string }; Returns: string
                           },
"request_pet_removal":
{ Args: { "p_note"?: string,"p_pet_id": string,"p_reason": string }; Returns: undefined
                           },
"require_superadmin":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"reserve_parking_spot":
{ Args: { "p_accepts_accessible"?: boolean,"p_ends_at": string,"p_spot_id": string,"p_starts_at": string,"p_unit_id": string }; Returns: {
              "cancelled_at": string | null,
"cancelled_by": string | null,
"community_id": string,
"counts_toward_limit": boolean,
"created_at": string,
"created_by": string | null,
"ends_at": string,
"id": string,
"moved_at": string | null,
"permit_id": string | null,
"person_id": string | null,
"spot_id": string,
"starts_at": string,
"unit_id": string,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "parking_reservations"
        isOneToOne: true
        isSetofReturn: false
      } },
"reserve_parking_spots":
{ Args: { "p_accepts_accessible"?: boolean,"p_ends_at": string,"p_spot_ids": (string)[],"p_starts_at": string,"p_unit_id": string }; Returns: {
              "cancelled_at": string | null,
"cancelled_by": string | null,
"community_id": string,
"counts_toward_limit": boolean,
"created_at": string,
"created_by": string | null,
"ends_at": string,
"id": string,
"moved_at": string | null,
"permit_id": string | null,
"person_id": string | null,
"spot_id": string,
"starts_at": string,
"unit_id": string,
"updated_at": string,
"updated_by": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "parking_reservations"
        isOneToOne: false
        isSetofReturn: true
      } },
"reset_concierge_pin":
{ Args: { "p_id": string }; Returns: undefined
                           },
"reset_secure_login":
{ Args: { "p_person_id": string }; Returns: undefined
                           },
"residence_certificate_document":
{ Args: { "p_id": string }; Returns: {
              "address": string,"code": string,"commune": string,"community_name": string,"community_rut": string,"company_name": string,"company_rut": string,"expires_at": string,"folio": number,"id": string,"issued_at": string,"logo_base64": string,"logo_height": number,"logo_width": number,"people": Json,"purpose": string,"representative_name": string,"representative_rut": string,"signature_base64": string,"signature_height": number,"signature_width": number,"unit_label": string,"validity_days": number
            }[]
                           },
"resolve_announcement":
{ Args: { "p_id": string,"p_resolved": boolean }; Returns: undefined
                           },
"retire_person":
{ Args: { "p_person_id": string,"p_pet_ids"?: (string)[],"p_unit_id": string,"p_vehicle_ids"?: (string)[] }; Returns: undefined
                           },
"review_concierge":
{ Args: { "p_approved": boolean,"p_id": string }; Returns: undefined
                           },
"review_frequent_visitor":
{ Args: { "p_approve": boolean,"p_id": string,"p_note"?: string }; Returns: undefined
                           },
"review_pet_removal":
{ Args: { "p_approve": boolean,"p_id": string,"p_reply"?: string }; Returns: undefined
                           },
"save_certificate_settings":
{ Args: { "p_address": string,"p_commune": string,"p_community_rut": string,"p_company_name": string,"p_company_rut": string,"p_representative_name": string,"p_representative_rut": string,"p_validity_days": number }; Returns: undefined
                           },
"save_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string }; Returns: string
                           },
"schedule_downtime":
{ Args: { "p_ends_at": string,"p_notice_days": number,"p_reason": string,"p_starts_at": string }; Returns: string
                           },
"secure_login_usage":
{ Args: Record<PropertyKey, never>; Returns: {
              "passkeys": number,"totp": number
            }[]
                           },
"send_pet_notice":
{ Args: { "p_note"?: string,"p_pet_id": string,"p_reason": string }; Returns: string
                           },
"send_pet_reminder":
{ Args: { "p_species": string }; Returns: number
                           },
"session_verified":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"set_announcement_document":
{ Args: { "p_bytes": number,"p_id": string,"p_name": string,"p_path": string }; Returns: undefined
                           },
"set_certificate_logo":
{ Args: { "p_height": number,"p_png_base64": string,"p_width": number }; Returns: undefined
                           },
"set_certificate_signature":
{ Args: { "p_height": number,"p_png_base64": string,"p_width": number }; Returns: undefined
                           },
"set_committee_email":
{ Args: { "p_email": string }; Returns: undefined
                           },
"set_concierge_active":
{ Args: { "p_active": boolean,"p_id": string }; Returns: undefined
                           },
"set_concierge_photo":
{ Args: { "p_id": string,"p_path"?: string }; Returns: string
                           },
"set_concierge_settings":
{ Args: { "p_pin_length": number,"p_shift_times": (string)[] }; Returns: undefined
                           },
"set_indicator_favorite":
{ Args: { "p_favorite": boolean,"p_key": string }; Returns: undefined
                           },
"set_own_committee_form":
{ Args: { "p_form": string }; Returns: undefined
                           },
"set_own_directory_phone":
{ Args: { "p_visible": boolean }; Returns: undefined
                           },
"set_own_pet_notifications":
{ Args: { "p_enabled": boolean }; Returns: undefined
                           },
"set_own_wall_notifications":
{ Args: { "p_enabled": boolean }; Returns: undefined
                           },
"set_parcel_photo":
{ Args: { "p_height": number,"p_id": string,"p_path": string,"p_thumb_path": string,"p_width": number }; Returns: undefined
                           },
"set_pet_managed":
{ Args: { "p_managed": boolean,"p_pet_id": string }; Returns: undefined
                           },
"set_plan_toggle":
{ Args: { "p_included": boolean,"p_key": string }; Returns: undefined
                           },
"set_toggle_enabled":
{ Args: { "p_enabled": boolean,"p_key": string }; Returns: undefined
                           },
"set_unit_rented":
{ Args: { "p_rented": boolean,"p_unit_id": string }; Returns: undefined
                           },
"shift_end_after":
{ Args: { "p_at": string,"p_community": string }; Returns: string
                           },
"short_name":
{ Args: { "p_full_name": string }; Returns: string
                           },
"start_concierge_shift":
{ Args: { "p_concierge_id": string,"p_pin": string }; Returns: Json
                           },
"start_downtime":
{ Args: { "p_reason": string }; Returns: string
                           },
"storage_path_ok":
{ Args: { "p_community": string,"p_parent": string,"p_path": string }; Returns: boolean
                           },
"title_case_name":
{ Args: { "p_name": string }; Returns: string
                           },
"unidentified_concierge_actions":
{ Args: { "p_days": number }; Returns: number
                           },
"unit_holders":
{ Args: { "p_unit_id": string }; Returns: (string)[]
                           },
"unit_household":
{ Args: { "p_unit_id": string }; Returns: {
              "foreign_id": string,"full_name": string,"id": string,"rut": string
            }[]
                           },
"unit_residence_certificates":
{ Args: { "p_unit_id": string }; Returns: {
              "expires_at": string,"folio": number,"id": string,"issued_at": string,"people": Json,"purpose": string,"unit_label": string
            }[]
                           },
"unit_residents":
{ Args: { "p_unit_ids": (string)[] }; Returns: (string)[]
                           },
"unit_short_names":
{ Args: Record<PropertyKey, never>; Returns: {
              "short_name": string,"unit_id": string
            }[]
                           },
"unit_visitor_entries":
{ Args: { "p_from": string,"p_unit_id": string }; Returns: {
              "company": string,"description": string,"entered_at": string,"exited_at": string,"first_name": string,"frequent_visitor_id": string,"id": string,"kind": Database["public"]['Enums']["visitor_kind"],"last_name": string,"parking": Database["public"]['Enums']["visitor_parking"],"plate": string,"reservation_id": string,"spot_id": string,"unidentified": boolean,"unit_id": string,"visitor_pass_id": string
            }[]
                           },
"update_announcement":
{ Args: { "p_body": string,"p_event_on": string,"p_from_time": string,"p_id": string,"p_title": string,"p_to_time": string,"p_visible_until": string }; Returns: undefined
                           },
"update_concierge":
{ Args: { "p_first_name": string,"p_id": string,"p_kind"?: string,"p_last_name": string,"p_rut": string }; Returns: undefined
                           },
"update_directory_contact_basics":
{ Args: { "p_id": string,"p_phone": string,"p_role_title": string,"p_unit_label": string }; Returns: undefined
                           },
"update_directory_group_phone":
{ Args: { "p_id": string,"p_phone": string }; Returns: undefined
                           },
"update_directory_note_text":
{ Args: { "p_body": string,"p_id": string }; Returns: undefined
                           },
"update_own_phone":
{ Args: { "p_phone": string }; Returns: undefined
                           },
"valid_concierge_pin":
{ Args: { "p_community": string,"p_pin": string }; Returns: boolean
                           },
"verify_residence_certificate":
{ Args: { "p_code": string }; Returns: {
              "community_name": string,"expires_at": string,"folio": number,"issued_at": string,"names": (string)[],"unit_label": string
            }[]
                           },
"withdraw_own_maintenance":
{ Args: { "p_id": string }; Returns: undefined
                           },
"work_permit_last_day":
{ Args: { "p": Omit<Database["public"]['Tables']["parking_work_permits"]['Row'], Database["public"]['Tables']["parking_work_permits"]['ComputedFields']>,"p_time_zone": string }; Returns: string
                           }
          }
          Enums: {
            "app_role": "resident"|"committee"|"events"|"concierge"|"admin"|"superadmin","frequent_visitor_relation": "family"|"household_worker"|"friend"|"other","frequent_visitor_status": "pending"|"approved"|"rejected"|"removed","maintenance_priority": "normal"|"urgent","maintenance_scope": "common"|"unit","maintenance_status": "open"|"in_progress"|"resolved"|"discarded","unit_relation": "owner"|"owner_spouse"|"tenant"|"other","visitor_kind": "visit"|"contractor"|"delivery"|"ride","visitor_parking": "visitor_spot"|"unit_parking"|"street"|"none"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["resident", "committee", "events", "concierge", "admin", "superadmin"],"frequent_visitor_relation": ["family", "household_worker", "friend", "other"],"frequent_visitor_status": ["pending", "approved", "rejected", "removed"],"maintenance_priority": ["normal", "urgent"],"maintenance_scope": ["common", "unit"],"maintenance_status": ["open", "in_progress", "resolved", "discarded"],"unit_relation": ["owner", "owner_spouse", "tenant", "other"],"visitor_kind": ["visit", "contractor", "delivery", "ride"],"visitor_parking": ["visitor_spot", "unit_parking", "street", "none"]
          }
        }
} as const
