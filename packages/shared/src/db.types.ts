
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "activity_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"group_id": string | null,"id": string,"payload": NonNullable<Json>,"subject_id": string | null,"subject_type": string,"type": Database["public"]['Enums']["activity_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"group_id"?: string | null,"id"?: string,"payload"?: NonNullable<Json>,"subject_id"?: string | null,"subject_type": string,"type": Database["public"]['Enums']["activity_type"]
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"group_id"?: string | null,"id"?: string,"payload"?: NonNullable<Json>,"subject_id"?: string | null,"subject_type"?: string,"type"?: Database["public"]['Enums']["activity_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activity_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activity_events_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"after": Json | null,"before": Json | null,"created_at": string,"entity": string,"entity_id": string | null,"id": string,"request_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"entity": string,"entity_id"?: string | null,"id"?: string,"request_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"entity"?: string,"entity_id"?: string | null,"id"?: string,"request_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"currencies": {
                  Row: {
                    "code": string,"minor_units": number,"symbol": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"minor_units": number,"symbol": string
                  }
                  Update: {
                    "code"?: string,"minor_units"?: number,"symbol"?: string
                  }
                  Relationships: [
                    
                  ]
                },"expense_attachments": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"expense_id": string,"file_name": string,"id": string,"mime_type": string,"size_bytes": number,"storage_path": string,"uploaded_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"expense_id": string,"file_name": string,"id"?: string,"mime_type": string,"size_bytes": number,"storage_path": string,"uploaded_by": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"expense_id"?: string,"file_name"?: string,"id"?: string,"mime_type"?: string,"size_bytes"?: number,"storage_path"?: string,"uploaded_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_attachments_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_attachments_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_attachments_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_categories": {
                  Row: {
                    "created_at": string,"created_by": string | null,"icon": string,"id": string,"is_system": boolean,"key": string,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"icon": string,"id"?: string,"is_system"?: boolean,"key": string,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"icon"?: string,"id"?: string,"is_system"?: boolean,"key"?: string,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_categories_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_categories_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_comments": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"deleted_at": string | null,"expense_id": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"body": string,"created_at"?: string,"deleted_at"?: string | null,"expense_id": string,"id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"deleted_at"?: string | null,"expense_id"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_comments_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_participants": {
                  Row: {
                    "created_at": string,"expense_id": string,"id": string,"is_excluded": boolean,"owed_minor": number,"percent_bp": number | null,"share_units": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expense_id": string,"id"?: string,"is_excluded"?: boolean,"owed_minor": number,"percent_bp"?: number | null,"share_units"?: number | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"expense_id"?: string,"id"?: string,"is_excluded"?: boolean,"owed_minor"?: number,"percent_bp"?: number | null,"share_units"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_participants_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_participants_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_participants_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_payers": {
                  Row: {
                    "amount_minor": number,"created_at": string,"expense_id": string,"id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"created_at"?: string,"expense_id": string,"id"?: string,"user_id": string
                  }
                  Update: {
                    "amount_minor"?: number,"created_at"?: string,"expense_id"?: string,"id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_payers_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_payers_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_payers_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount_minor": number,"category_id": string,"client_request_id": string | null,"created_at": string,"created_by": string,"currency": string,"deleted_at": string | null,"deleted_by": string | null,"description": string,"expense_date": string,"group_id": string | null,"id": string,"notes": string | null,"split_method": Database["public"]['Enums']["split_method"],"updated_at": string,"updated_by": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"category_id": string,"client_request_id"?: string | null,"created_at"?: string,"created_by": string,"currency"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"description": string,"expense_date"?: string,"group_id"?: string | null,"id"?: string,"notes"?: string | null,"split_method": Database["public"]['Enums']["split_method"],"updated_at"?: string,"updated_by": string,"version"?: number
                  }
                  Update: {
                    "amount_minor"?: number,"category_id"?: string,"client_request_id"?: string | null,"created_at"?: string,"created_by"?: string,"currency"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"description"?: string,"expense_date"?: string,"group_id"?: string | null,"id"?: string,"notes"?: string | null,"split_method"?: Database["public"]['Enums']["split_method"],"updated_at"?: string,"updated_by"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "expense_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_currency_fkey"
      columns: ["currency"]
isOneToOne: false
      referencedRelation: "currencies"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "expenses_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"friendships": {
                  Row: {
                    "addressee_id": string,"created_at": string,"id": string,"requester_id": string,"responded_at": string | null,"status": Database["public"]['Enums']["friendship_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "addressee_id": string,"created_at"?: string,"id"?: string,"requester_id": string,"responded_at"?: string | null,"status"?: Database["public"]['Enums']["friendship_status"],"updated_at"?: string
                  }
                  Update: {
                    "addressee_id"?: string,"created_at"?: string,"id"?: string,"requester_id"?: string,"responded_at"?: string | null,"status"?: Database["public"]['Enums']["friendship_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "friendships_addressee_id_fkey"
      columns: ["addressee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friendships_addressee_id_fkey"
      columns: ["addressee_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friendships_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "friendships_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"group_invitations": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"expires_at": string,"group_id": string,"id": string,"invited_by": string,"invited_email": string | null,"invited_user_id": string | null,"revoked_at": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"expires_at"?: string,"group_id": string,"id"?: string,"invited_by": string,"invited_email"?: string | null,"invited_user_id"?: string | null,"revoked_at"?: string | null,"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"expires_at"?: string,"group_id"?: string,"id"?: string,"invited_by"?: string,"invited_email"?: string | null,"invited_user_id"?: string | null,"revoked_at"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_invitations_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_invitations_invited_user_id_fkey"
      columns: ["invited_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_invitations_invited_user_id_fkey"
      columns: ["invited_user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"group_members": {
                  Row: {
                    "group_id": string,"invited_by": string | null,"joined_at": string,"left_at": string | null,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "group_id": string,"invited_by"?: string | null,"joined_at"?: string,"left_at"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "group_id"?: string,"invited_by"?: string | null,"joined_at"?: string,"left_at"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_members_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_members_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_members_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"groups": {
                  Row: {
                    "archived_at": string | null,"category": Database["public"]['Enums']["group_category"],"cover_url": string | null,"created_at": string,"created_by": string,"currency": string,"deleted_at": string | null,"description": string | null,"id": string,"name": string,"simplify_debts": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"category"?: Database["public"]['Enums']["group_category"],"cover_url"?: string | null,"created_at"?: string,"created_by": string,"currency"?: string,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"name": string,"simplify_debts"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"category"?: Database["public"]['Enums']["group_category"],"cover_url"?: string | null,"created_at"?: string,"created_by"?: string,"currency"?: string,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"name"?: string,"simplify_debts"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "groups_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "groups_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "groups_currency_fkey"
      columns: ["currency"]
isOneToOne: false
      referencedRelation: "currencies"
      referencedColumns: ["code"]
    }
                  ]
                },"idempotency_keys": {
                  Row: {
                    "created_at": string,"endpoint": string,"expires_at": string,"key": string,"request_hash": string,"response": Json | null,"status": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"endpoint": string,"expires_at"?: string,"key": string,"request_hash": string,"response"?: Json | null,"status"?: number,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"endpoint"?: string,"expires_at"?: string,"key"?: string,"request_hash"?: string,"response"?: Json | null,"status"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "idempotency_keys_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "idempotency_keys_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"data": NonNullable<Json>,"id": string,"read_at": string | null,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"read_at"?: string | null,"title": string,"type": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"read_at"?: string | null,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_details": {
                  Row: {
                    "payee_name": string | null,"updated_at": string,"upi_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "payee_name"?: string | null,"updated_at"?: string,"upi_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "payee_name"?: string | null,"updated_at"?: string,"upi_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_details_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_details_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"default_currency": string,"deleted_at": string | null,"display_name": string,"email": string,"email_verified_at": string | null,"id": string,"onboarded_at": string | null,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"default_currency"?: string,"deleted_at"?: string | null,"display_name": string,"email": string,"email_verified_at"?: string | null,"id": string,"onboarded_at"?: string | null,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"default_currency"?: string,"deleted_at"?: string | null,"display_name"?: string,"email"?: string,"email_verified_at"?: string | null,"id"?: string,"onboarded_at"?: string | null,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_default_currency_fkey"
      columns: ["default_currency"]
isOneToOne: false
      referencedRelation: "currencies"
      referencedColumns: ["code"]
    }
                  ]
                },"settlements": {
                  Row: {
                    "amount_minor": number,"confirmed_at": string | null,"confirmed_by": string | null,"created_at": string,"currency": string,"dispute_reason": string | null,"disputed_at": string | null,"disputed_by": string | null,"from_user_id": string,"group_id": string | null,"id": string,"method": Database["public"]['Enums']["settlement_method"],"note": string | null,"payer_reference": string | null,"recorded_by": string,"settled_on": string,"status": Database["public"]['Enums']["settlement_status"],"to_user_id": string,"updated_at": string,"verification": Database["public"]['Enums']["settlement_verification"],"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"currency"?: string,"dispute_reason"?: string | null,"disputed_at"?: string | null,"disputed_by"?: string | null,"from_user_id": string,"group_id"?: string | null,"id"?: string,"method"?: Database["public"]['Enums']["settlement_method"],"note"?: string | null,"payer_reference"?: string | null,"recorded_by": string,"settled_on"?: string,"status"?: Database["public"]['Enums']["settlement_status"],"to_user_id": string,"updated_at"?: string,"verification"?: Database["public"]['Enums']["settlement_verification"],"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "amount_minor"?: number,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"currency"?: string,"dispute_reason"?: string | null,"disputed_at"?: string | null,"disputed_by"?: string | null,"from_user_id"?: string,"group_id"?: string | null,"id"?: string,"method"?: Database["public"]['Enums']["settlement_method"],"note"?: string | null,"payer_reference"?: string | null,"recorded_by"?: string,"settled_on"?: string,"status"?: Database["public"]['Enums']["settlement_status"],"to_user_id"?: string,"updated_at"?: string,"verification"?: Database["public"]['Enums']["settlement_verification"],"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "settlements_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_currency_fkey"
      columns: ["currency"]
isOneToOne: false
      referencedRelation: "currencies"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "settlements_disputed_by_fkey"
      columns: ["disputed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_disputed_by_fkey"
      columns: ["disputed_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_from_user_id_fkey"
      columns: ["from_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_from_user_id_fkey"
      columns: ["from_user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_to_user_id_fkey"
      columns: ["to_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_to_user_id_fkey"
      columns: ["to_user_id"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_settings": {
                  Row: {
                    "created_at": string,"locale": string,"notify_email": boolean,"notify_in_app": boolean,"simplify_default": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"locale"?: string,"notify_email"?: boolean,"notify_in_app"?: boolean,"simplify_default"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"locale"?: string,"notify_email"?: boolean,"notify_in_app"?: boolean,"simplify_default"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_settings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_settings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "public_profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "public_profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"display_name": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                           "avatar_url"?: string | null,"created_at"?: string | null,"display_name"?: string | null,"id"?: string | null
                         }
                        Update: {
                           "avatar_url"?: string | null,"created_at"?: string | null,"display_name"?: string | null,"id"?: string | null
                         }
                        Relationships: [
                    
                  ]
                },"v_ledger_entries": {
                  Row: {
                    "currency": string | null,"delta_minor": number | null,"group_id": string | null,"kind": string | null,"occurred_on": string | null,"ref_id": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "accept_group_invite":
{ Args: { "p_token": string }; Returns: string
                           },
"add_group_members":
{ Args: { "p_group": string,"p_user_ids": (string)[] }; Returns: number
                           },
"are_friends":
{ Args: { "p_other": string }; Returns: boolean
                           },
"assert_expense_allocations":
{ Args: { "p_expense": string }; Returns: undefined
                           },
"assert_expense_members":
{ Args: { "p_group": string,"p_participants": Json,"p_payers": Json }; Returns: undefined
                           },
"assert_expense_totals":
{ Args: { "p_expense": string }; Returns: undefined
                           },
"can_see_expense":
{ Args: { "p_expense": string }; Returns: boolean
                           },
"can_view_payment_details":
{ Args: { "p_target": string }; Returns: boolean
                           },
"can_view_profile":
{ Args: { "p_target": string }; Returns: boolean
                           },
"confirm_settlement":
{ Args: { "p_settlement": string }; Returns: undefined
                           },
"create_expense":
{ Args: { "p_client_request_id"?: string,"p_payload": Json }; Returns: string
                           },
"create_group":
{ Args: { "p_category"?: Database["public"]['Enums']["group_category"],"p_description"?: string,"p_member_ids"?: (string)[],"p_name": string }; Returns: string
                           },
"create_group_invite":
{ Args: { "p_group": string }; Returns: {
              "expires_at": string,"token": string
            }[]
                           },
"delete_expense":
{ Args: { "p_expected_version": number,"p_expense": string }; Returns: undefined
                           },
"dispute_settlement":
{ Args: { "p_reason": string,"p_settlement": string }; Returns: undefined
                           },
"expense_snapshot":
{ Args: { "p_expense": string }; Returns: Json
                           },
"get_dashboard_summary":
{ Args: { "p_from"?: string,"p_to"?: string }; Returns: {
              "group_count": number,"month_paid_minor": number,"month_spend_minor": number,"net_minor": number,"owe_minor": number,"owed_minor": number
            }[]
                           },
"get_expense_history":
{ Args: { "p_expense": string }; Returns: {
              "action": string,"actor_id": string,"after": Json,"before": Json,"changed_at": string
            }[]
                           },
"get_group_balances":
{ Args: { "p_group": string }; Returns: {
              "net_minor": number,"user_id": string
            }[]
                           },
"get_group_category_report":
{ Args: { "p_from": string,"p_group": string,"p_to": string }; Returns: {
              "category_name": string,"my_share_minor": number,"total_minor": number
            }[]
                           },
"get_group_member_report":
{ Args: { "p_from": string,"p_group": string,"p_to": string }; Returns: {
              "display_name": string,"paid_minor": number,"share_minor": number,"user_id": string
            }[]
                           },
"get_invite_preview":
{ Args: { "p_token": string }; Returns: {
              "expires_at": string,"group_name": string,"member_count": number
            }[]
                           },
"get_my_group_summaries":
{ Args: Record<PropertyKey, never>; Returns: {
              "category": Database["public"]['Enums']["group_category"],"currency": string,"group_id": string,"last_activity_at": string,"member_count": number,"my_net_minor": number,"my_role": Database["public"]['Enums']["member_role"],"name": string
            }[]
                           },
"get_overall_balances":
{ Args: Record<PropertyKey, never>; Returns: {
              "group_id": string,"net_minor": number
            }[]
                           },
"is_group_admin":
{ Args: { "p_group": string }; Returns: boolean
                           },
"is_group_member":
{ Args: { "p_group": string }; Returns: boolean
                           },
"keepalive":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"leave_group":
{ Args: { "p_group": string }; Returns: undefined
                           },
"notify_user":
{ Args: { "p_actor": string,"p_body": string,"p_data"?: Json,"p_title": string,"p_type": string,"p_user": string }; Returns: undefined
                           },
"record_settlement":
{ Args: { "p_amount": number,"p_from": string,"p_group": string,"p_method"?: Database["public"]['Enums']["settlement_method"],"p_note"?: string,"p_payer_reference"?: string,"p_settled_on"?: string,"p_to": string }; Returns: string
                           },
"remove_friend":
{ Args: { "p_other": string }; Returns: undefined
                           },
"remove_group_member":
{ Args: { "p_group": string,"p_user": string }; Returns: undefined
                           },
"search_users":
{ Args: { "p_query": string }; Returns: {
              "avatar_url": string,"display_name": string,"email_masked": string,"is_friend": boolean,"request_pending": boolean,"user_id": string
            }[]
                           },
"set_payment_details":
{ Args: { "p_upi_id": string }; Returns: undefined
                           },
"update_expense":
{ Args: { "p_expected_version": number,"p_expense": string,"p_payload": Json }; Returns: undefined
                           },
"update_group":
{ Args: { "p_category"?: Database["public"]['Enums']["group_category"],"p_description"?: string,"p_group": string,"p_name"?: string,"p_simplify"?: boolean }; Returns: undefined
                           },
"void_settlement":
{ Args: { "p_reason": string,"p_settlement": string }; Returns: undefined
                           }
          }
          Enums: {
            "activity_type": "expense_created"|"expense_updated"|"expense_deleted"|"settlement_recorded"|"settlement_confirmed"|"settlement_disputed"|"settlement_voided"|"group_created"|"group_updated"|"member_joined"|"member_left","friendship_status": "pending"|"accepted"|"rejected"|"cancelled"|"blocked","group_category": "home"|"trip"|"couple"|"event"|"general"|"other","member_role": "owner"|"admin"|"member","settlement_method": "cash"|"upi"|"bank"|"card"|"other","settlement_status": "pending"|"confirmed"|"disputed"|"voided","settlement_verification": "user_reported"|"recipient_confirmed","split_method": "equal"|"exact"|"percent"|"shares"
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
  "public": {
          Enums: {
            "activity_type": ["expense_created", "expense_updated", "expense_deleted", "settlement_recorded", "settlement_confirmed", "settlement_disputed", "settlement_voided", "group_created", "group_updated", "member_joined", "member_left"],"friendship_status": ["pending", "accepted", "rejected", "cancelled", "blocked"],"group_category": ["home", "trip", "couple", "event", "general", "other"],"member_role": ["owner", "admin", "member"],"settlement_method": ["cash", "upi", "bank", "card", "other"],"settlement_status": ["pending", "confirmed", "disputed", "voided"],"settlement_verification": ["user_reported", "recipient_confirmed"],"split_method": ["equal", "exact", "percent", "shares"]
          }
        }
} as const
