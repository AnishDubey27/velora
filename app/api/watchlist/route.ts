export const dynamic = 'force-dynamic';
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { isGuestUser } from "@/lib/guest";

async function rejectNonGetGuestOrUnauth() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      response: NextResponse.json(
        { error: "Unauthorized. Please sign in." },
        { status: 401 }
      ),
    };
  }

  if (isGuestUser(user)) {
    return {
      response: NextResponse.json(
        { error: "Sign up to save your own portfolio" },
        { status: 403 }
      ),
    };
  }

  return { supabase, user };
}

export async function GET() {
  try {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized. Please sign in." },
        { status: 401 }
      );
    }

    if (isGuestUser(user)) {
      return NextResponse.json({ items: [], isGuest: true });
    }

    const { data, error } = await supabase
      .from("watchlist")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      throw error;
    }

    return NextResponse.json({ items: data ?? [] });
  } catch (error) {
    console.error("[/api/watchlist GET]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to fetch watchlist.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await rejectNonGetGuestOrUnauth();
    if ("response" in auth) {
      return auth.response;
    }
    const { supabase, user } = auth;

    const body = await request.json();
    const { symbol, name } = body;

    if (!symbol) {
      return NextResponse.json(
        { error: "'symbol' is required in request body." },
        { status: 400 }
      );
    }

    // Upsert to prevent duplicates (assumes unique constraint on user_id + symbol)
    const { data, error } = await supabase
      .from("watchlist")
      .upsert(
        {
          user_id: user.id,
          symbol: symbol.toUpperCase(),
          name: name || null,
        },
        { onConflict: "user_id,symbol" }
      )
      .select()
      .single();

    if (error) {
      throw error;
    }

    return NextResponse.json({ item: data }, { status: 201 });
  } catch (error) {
    console.error("[/api/watchlist POST]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to add to watchlist.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await rejectNonGetGuestOrUnauth();
    if ("response" in auth) {
      return auth.response;
    }
    const { supabase, user } = auth;

    const body = await request.json();
    const { symbol } = body;

    if (!symbol) {
      return NextResponse.json(
        { error: "'symbol' is required in request body." },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from("watchlist")
      .delete()
      .eq("user_id", user.id)
      .eq("symbol", symbol.toUpperCase());

    if (error) {
      throw error;
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[/api/watchlist DELETE]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to remove from watchlist.",
      },
      { status: 500 }
    );
  }
}

export async function PUT() {
  try {
    const auth = await rejectNonGetGuestOrUnauth();
    if ("response" in auth) {
      return auth.response;
    }
    return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
  } catch (error) {
    console.error("[/api/watchlist PUT]", error);
    return NextResponse.json({ error: "Failed to process request." }, { status: 500 });
  }
}

export async function PATCH() {
  try {
    const auth = await rejectNonGetGuestOrUnauth();
    if ("response" in auth) {
      return auth.response;
    }
    return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
  } catch (error) {
    console.error("[/api/watchlist PATCH]", error);
    return NextResponse.json({ error: "Failed to process request." }, { status: 500 });
  }
}
