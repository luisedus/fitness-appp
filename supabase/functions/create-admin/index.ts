import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Solo un administrador con sesión puede ejecutar esta función.
    const authHeader = req.headers.get("Authorization") ?? "";
    const caller = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: who } = await caller.auth.getUser();
    const { data: isAdmin } = who?.user ? await caller.rpc("is_admin", { _user_id: who.user.id }) : { data: false };
    if (!isAdmin) {
      return new Response(JSON.stringify({ success: false, error: "No autorizado." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const email = "admin@admin.com";
    // La contraseña ya no está escrita en el código: se define como secreto de la función
    // (Supabase → Edge Functions → Secrets → ADMIN_PASSWORD).
    const password = Deno.env.get("ADMIN_PASSWORD");
    if (!password || password.length < 12) {
      return new Response(
        JSON.stringify({ success: false, error: "Configura el secreto ADMIN_PASSWORD (mínimo 12 caracteres)." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Check if admin exists
    const { data: existingUsers } = await supabaseAdmin.auth.admin.listUsers();
    const existing = existingUsers?.users?.find((u) => u.email === email);

    if (existing) {
      // Ensure profile exists
      await supabaseAdmin.from("profiles").upsert({
        id: existing.id,
        name: "ADMIN MASTER",
        email,
        role: "admin",
      }, { onConflict: "id" });

      return new Response(JSON.stringify({ success: true, message: "Admin already exists" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Create admin
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: "ADMIN MASTER", role: "admin" },
    });

    if (error) throw error;

    // Ensure profile
    await supabaseAdmin.from("profiles").upsert({
      id: data.user.id,
      name: "ADMIN MASTER",
      email,
      role: "admin",
    }, { onConflict: "id" });

    return new Response(JSON.stringify({ success: true, message: "Admin created" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: "Error interno." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
