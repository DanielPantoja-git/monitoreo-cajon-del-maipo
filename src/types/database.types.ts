// Generado desde Supabase (proyecto monitoreo-cajon-del-maipo). No editar a mano.
// Regenerar tras cada migración (ver docs/DATABASE.md).

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: number
          metadata: Json
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: never
          metadata?: Json
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: never
          metadata?: Json
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      device_events: {
        Row: {
          description: string | null
          device_id: string
          event_timestamp: string | null
          event_type: string
          id: number
          metadata: Json
          received_at: string
        }
        Insert: {
          description?: string | null
          device_id: string
          event_timestamp?: string | null
          event_type: string
          id?: never
          metadata?: Json
          received_at?: string
        }
        Update: {
          description?: string | null
          device_id?: string
          event_timestamp?: string | null
          event_type?: string
          id?: never
          metadata?: Json
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_events_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      devices: {
        Row: {
          created_at: string
          credential_hash: string | null
          credential_rotated_at: string | null
          device_code: string
          id: string
          installed_at: string | null
          is_active: boolean
          is_simulated: boolean
          last_seen_at: string | null
          name: string
          revoked_at: string | null
          sensor_configuration: Json
          station_id: string
          time_quality: Database["public"]["Enums"]["time_quality"] | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          credential_hash?: string | null
          credential_rotated_at?: string | null
          device_code: string
          id?: string
          installed_at?: string | null
          is_active?: boolean
          is_simulated?: boolean
          last_seen_at?: string | null
          name: string
          revoked_at?: string | null
          sensor_configuration?: Json
          station_id: string
          time_quality?: Database["public"]["Enums"]["time_quality"] | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          credential_hash?: string | null
          credential_rotated_at?: string | null
          device_code?: string
          id?: string
          installed_at?: string | null
          is_active?: boolean
          is_simulated?: boolean
          last_seen_at?: string | null
          name?: string
          revoked_at?: string | null
          sensor_configuration?: Json
          station_id?: string
          time_quality?: Database["public"]["Enums"]["time_quality"] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "devices_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
        ]
      }
      measurement_revisions: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: number
          measurement_id: string
          new_version: Json
          previous_version: Json
          reason: string
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: never
          measurement_id: string
          new_version: Json
          previous_version: Json
          reason: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: never
          measurement_id?: string
          new_version?: Json
          previous_version?: Json
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "measurement_revisions_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "measurement_revisions_measurement_id_fkey"
            columns: ["measurement_id"]
            isOneToOne: false
            referencedRelation: "measurements"
            referencedColumns: ["id"]
          },
        ]
      }
      measurements: {
        Row: {
          calibration_reference: string | null
          created_at: string
          device_id: string | null
          entered_at_client: string | null
          estimated_min_value: number | null
          external_id: string | null
          id: string
          instrument_type: string | null
          measured_at: string
          measurement_status: Database["public"]["Enums"]["measurement_status"]
          notes: string | null
          observer_id: string | null
          period_end: string | null
          period_start: string | null
          photo_path: string | null
          precipitation_form:
            | Database["public"]["Enums"]["precipitation_form"]
            | null
          received_at_server: string
          sensor_conditions: string | null
          snow_melt_method: string | null
          source: Database["public"]["Enums"]["measurement_source"]
          station_id: string
          time_quality: Database["public"]["Enums"]["time_quality"]
          timezone: string
          unit: string
          updated_at: string
          validation_status: Database["public"]["Enums"]["validation_status"]
          value: number | null
          variable_type: Database["public"]["Enums"]["variable_type"]
        }
        Insert: {
          calibration_reference?: string | null
          created_at?: string
          device_id?: string | null
          entered_at_client?: string | null
          estimated_min_value?: number | null
          external_id?: string | null
          id?: string
          instrument_type?: string | null
          measured_at: string
          measurement_status: Database["public"]["Enums"]["measurement_status"]
          notes?: string | null
          observer_id?: string | null
          period_end?: string | null
          period_start?: string | null
          photo_path?: string | null
          precipitation_form?:
            | Database["public"]["Enums"]["precipitation_form"]
            | null
          received_at_server?: string
          sensor_conditions?: string | null
          snow_melt_method?: string | null
          source: Database["public"]["Enums"]["measurement_source"]
          station_id: string
          time_quality?: Database["public"]["Enums"]["time_quality"]
          timezone?: string
          unit: string
          updated_at?: string
          validation_status?: Database["public"]["Enums"]["validation_status"]
          value?: number | null
          variable_type: Database["public"]["Enums"]["variable_type"]
        }
        Update: {
          calibration_reference?: string | null
          created_at?: string
          device_id?: string | null
          entered_at_client?: string | null
          estimated_min_value?: number | null
          external_id?: string | null
          id?: string
          instrument_type?: string | null
          measured_at?: string
          measurement_status?: Database["public"]["Enums"]["measurement_status"]
          notes?: string | null
          observer_id?: string | null
          period_end?: string | null
          period_start?: string | null
          photo_path?: string | null
          precipitation_form?:
            | Database["public"]["Enums"]["precipitation_form"]
            | null
          received_at_server?: string
          sensor_conditions?: string | null
          snow_melt_method?: string | null
          source?: Database["public"]["Enums"]["measurement_source"]
          station_id?: string
          time_quality?: Database["public"]["Enums"]["time_quality"]
          timezone?: string
          unit?: string
          updated_at?: string
          validation_status?: Database["public"]["Enums"]["validation_status"]
          value?: number | null
          variable_type?: Database["public"]["Enums"]["variable_type"]
        }
        Relationships: [
          {
            foreignKeyName: "measurements_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "measurements_observer_id_fkey"
            columns: ["observer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "measurements_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
        ]
      }
      observation_revisions: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: number
          new_version: Json
          observation_id: string
          previous_version: Json
          reason: string
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_version: Json
          observation_id: string
          previous_version: Json
          reason: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_version?: Json
          observation_id?: string
          previous_version?: Json
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "observation_revisions_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "observation_revisions_observation_id_fkey"
            columns: ["observation_id"]
            isOneToOne: false
            referencedRelation: "observations"
            referencedColumns: ["id"]
          },
        ]
      }
      observations: {
        Row: {
          category: Database["public"]["Enums"]["observation_category"]
          created_at: string
          description: string
          entered_at_client: string | null
          external_id: string | null
          id: string
          location_note: string | null
          moderated_at: string | null
          moderated_by: string | null
          moderation_note: string | null
          moderation_status: Database["public"]["Enums"]["moderation_status"]
          observed_at: string
          observer_id: string | null
          photo_path: string | null
          public_photo_path: string | null
          published_at: string | null
          received_at_server: string
          sector: string | null
          source: Database["public"]["Enums"]["measurement_source"]
          station_id: string | null
          updated_at: string
        }
        Insert: {
          category: Database["public"]["Enums"]["observation_category"]
          created_at?: string
          description: string
          entered_at_client?: string | null
          external_id?: string | null
          id?: string
          location_note?: string | null
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_note?: string | null
          moderation_status?: Database["public"]["Enums"]["moderation_status"]
          observed_at: string
          observer_id?: string | null
          photo_path?: string | null
          public_photo_path?: string | null
          published_at?: string | null
          received_at_server?: string
          sector?: string | null
          source?: Database["public"]["Enums"]["measurement_source"]
          station_id?: string | null
          updated_at?: string
        }
        Update: {
          category?: Database["public"]["Enums"]["observation_category"]
          created_at?: string
          description?: string
          entered_at_client?: string | null
          external_id?: string | null
          id?: string
          location_note?: string | null
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_note?: string | null
          moderation_status?: Database["public"]["Enums"]["moderation_status"]
          observed_at?: string
          observer_id?: string | null
          photo_path?: string | null
          public_photo_path?: string | null
          published_at?: string | null
          received_at_server?: string
          sector?: string | null
          source?: Database["public"]["Enums"]["measurement_source"]
          station_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "observations_moderated_by_fkey"
            columns: ["moderated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "observations_observer_id_fkey"
            columns: ["observer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "observations_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_status: Database["public"]["Enums"]["account_status"]
          created_at: string
          disabled_at: string | null
          full_name: string | null
          id: string
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        Insert: {
          account_status?: Database["public"]["Enums"]["account_status"]
          created_at?: string
          disabled_at?: string | null
          full_name?: string | null
          id: string
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          account_status?: Database["public"]["Enums"]["account_status"]
          created_at?: string
          disabled_at?: string | null
          full_name?: string | null
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: []
      }
      station_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          can_manage_devices: boolean
          id: string
          is_active: boolean
          notes: string | null
          revoked_at: string | null
          revoked_by: string | null
          station_id: string
          user_id: string
        }
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          can_manage_devices?: boolean
          id?: string
          is_active?: boolean
          notes?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          station_id: string
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          can_manage_devices?: boolean
          id?: string
          is_active?: boolean
          notes?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          station_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "station_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "station_assignments_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "station_assignments_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "station_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stations: {
        Row: {
          calibration_method: string | null
          created_at: string
          created_by: string | null
          description: string | null
          elevation_m: number | null
          elevation_verified: boolean
          exposure_notes: string | null
          gauge_capacity_mm: number | null
          gauge_type: string | null
          id: string
          installation_date: string | null
          installation_notes: string | null
          is_active: boolean
          is_calibrated: boolean
          is_public: boolean
          is_simulated: boolean
          latitude_private: number | null
          latitude_public: number
          longitude_private: number | null
          longitude_public: number
          name: string
          sector: string
          station_code: string
          status: Database["public"]["Enums"]["station_status"]
          updated_at: string
        }
        Insert: {
          calibration_method?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          elevation_m?: number | null
          elevation_verified?: boolean
          exposure_notes?: string | null
          gauge_capacity_mm?: number | null
          gauge_type?: string | null
          id?: string
          installation_date?: string | null
          installation_notes?: string | null
          is_active?: boolean
          is_calibrated?: boolean
          is_public?: boolean
          is_simulated?: boolean
          latitude_private?: number | null
          latitude_public: number
          longitude_private?: number | null
          longitude_public: number
          name: string
          sector: string
          station_code: string
          status?: Database["public"]["Enums"]["station_status"]
          updated_at?: string
        }
        Update: {
          calibration_method?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          elevation_m?: number | null
          elevation_verified?: boolean
          exposure_notes?: string | null
          gauge_capacity_mm?: number | null
          gauge_type?: string | null
          id?: string
          installation_date?: string | null
          installation_notes?: string | null
          is_active?: boolean
          is_calibrated?: boolean
          is_public?: boolean
          is_simulated?: boolean
          latitude_private?: number | null
          latitude_public?: number
          longitude_private?: number | null
          longitude_public?: number
          name?: string
          sector?: string
          station_code?: string
          status?: Database["public"]["Enums"]["station_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      system_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: [
          {
            foreignKeyName: "system_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_correct_measurement: {
        Args: { p_changes: Json; p_measurement_id: string; p_reason: string }
        Returns: undefined
      }
      admin_list_users: {
        Args: never
        Returns: {
          account_status: Database["public"]["Enums"]["account_status"]
          created_at: string
          disabled_at: string
          email: string
          full_name: string
          id: string
          last_sign_in_at: string
          role: Database["public"]["Enums"]["user_role"]
          stations: Json
        }[]
      }
      admin_moderate_observation: {
        Args: {
          p_observation_id: string
          p_public_photo_path?: string
          p_reason: string
          p_status: Database["public"]["Enums"]["moderation_status"]
        }
        Returns: undefined
      }
      admin_purge_simulated_data: { Args: never; Returns: Json }
      admin_revoke_sessions: {
        Args: { p_reason: string; p_user_id: string }
        Returns: undefined
      }
      admin_set_account_status: {
        Args: {
          p_reason: string
          p_status: Database["public"]["Enums"]["account_status"]
          p_user_id: string
        }
        Returns: undefined
      }
      admin_set_measurement_validation: {
        Args: {
          p_measurement_id: string
          p_reason: string
          p_status: Database["public"]["Enums"]["validation_status"]
        }
        Returns: undefined
      }
      admin_set_role: {
        Args: {
          p_reason: string
          p_role: Database["public"]["Enums"]["user_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      device_create: {
        Args: {
          p_device_code: string
          p_installed_at?: string
          p_name: string
          p_sensor_configuration: Json
          p_station_id: string
        }
        Returns: {
          device_code: string
          device_id: string
          secret: string
        }[]
      }
      device_ingest: {
        Args: { p_device_code: string; p_payload: Json; p_secret: string }
        Returns: Json
      }
      device_revoke: {
        Args: { p_device_id: string; p_reason: string }
        Returns: undefined
      }
      device_rotate_credential: {
        Args: { p_device_id: string }
        Returns: string
      }
      device_update: {
        Args: {
          p_device_id: string
          p_installed_at?: string
          p_name: string
          p_sensor_configuration: Json
        }
        Returns: undefined
      }
      get_manageable_stations: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          is_simulated: boolean
          name: string
          sector: string
          station_code: string
        }[]
      }
      get_my_stations: {
        Args: never
        Returns: {
          assigned_at: string
          calibration_method: string
          description: string
          elevation_m: number
          elevation_verified: boolean
          exposure_notes: string
          gauge_capacity_mm: number
          gauge_type: string
          id: string
          installation_date: string
          installation_notes: string
          is_active: boolean
          is_calibrated: boolean
          is_public: boolean
          is_simulated: boolean
          latitude_private: number
          latitude_public: number
          longitude_private: number
          longitude_public: number
          name: string
          sector: string
          station_code: string
          status: Database["public"]["Enums"]["station_status"]
          updated_at: string
        }[]
      }
    }
    Enums: {
      account_status: "invited" | "active" | "disabled"
      measurement_source: "community" | "automatic" | "simulated"
      measurement_status:
        | "quantified"
        | "zero"
        | "trace"
        | "snow"
        | "overflow"
        | "not_measured"
        | "instrument_unavailable"
        | "doubtful"
      moderation_status:
        | "pending_review"
        | "needs_clarification"
        | "published_unverified"
        | "verified"
        | "rejected"
        | "marked_incorrect"
      observation_category:
        | "river_flow_increase"
        | "landslide"
        | "rockfall"
        | "water_accumulation"
        | "road_damage"
        | "connectivity_issue"
        | "hail"
        | "snow"
        | "other"
      precipitation_form:
        | "rain"
        | "drizzle"
        | "snow"
        | "hail"
        | "mixed"
        | "unknown"
      station_status:
        | "operational"
        | "maintenance"
        | "out_of_service"
        | "retired"
      time_quality:
        | "server"
        | "client"
        | "ntp"
        | "rtc"
        | "estimated"
        | "unknown"
      user_role: "observer" | "admin"
      validation_status: "pending_review" | "validated" | "flagged" | "rejected"
      variable_type: "precipitation" | "temperature"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      account_status: ["invited", "active", "disabled"],
      measurement_source: ["community", "automatic", "simulated"],
      measurement_status: [
        "quantified",
        "zero",
        "trace",
        "snow",
        "overflow",
        "not_measured",
        "instrument_unavailable",
        "doubtful",
      ],
      moderation_status: [
        "pending_review",
        "needs_clarification",
        "published_unverified",
        "verified",
        "rejected",
        "marked_incorrect",
      ],
      observation_category: [
        "river_flow_increase",
        "landslide",
        "rockfall",
        "water_accumulation",
        "road_damage",
        "connectivity_issue",
        "hail",
        "snow",
        "other",
      ],
      precipitation_form: [
        "rain",
        "drizzle",
        "snow",
        "hail",
        "mixed",
        "unknown",
      ],
      station_status: [
        "operational",
        "maintenance",
        "out_of_service",
        "retired",
      ],
      time_quality: ["server", "client", "ntp", "rtc", "estimated", "unknown"],
      user_role: ["observer", "admin"],
      validation_status: ["pending_review", "validated", "flagged", "rejected"],
      variable_type: ["precipitation", "temperature"],
    },
  },
} as const
