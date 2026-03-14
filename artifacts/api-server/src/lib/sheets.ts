const APPS_SCRIPT_URL = process.env.APPS_SCRIPT_URL!;

function parseSheetResponse(text: string): any {
  let cleaned = text.trim();

  // Strip JSONP wrapper: callback({...}) or callback([...])
  const jsonpMatch = cleaned.match(/^[a-zA-Z_$][a-zA-Z0-9_$]*\s*\(([\s\S]*)\)\s*;?\s*$/);
  if (jsonpMatch) {
    cleaned = jsonpMatch[1].trim();
  }

  try {
    return JSON.parse(cleaned);
  } catch {
    console.error("sheets parse error, raw response:", text.slice(0, 300));
    throw new Error("Invalid response from Google Sheets");
  }
}

export async function sheetsGet(params: Record<string, string>): Promise<any> {
  const query = new URLSearchParams(params).toString();
  const url = `${APPS_SCRIPT_URL}?${query}`;
  const res = await fetch(url, {
    redirect: "follow",
    headers: { Accept: "application/json" },
  });
  const text = await res.text();
  return parseSheetResponse(text);
}

export async function sheetsPost(params: Record<string, string>, body: object): Promise<any> {
  const query = new URLSearchParams(params).toString();
  const url = `${APPS_SCRIPT_URL}?${query}`;
  const res = await fetch(url, {
    method: "POST",
    redirect: "follow",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  return parseSheetResponse(text);
}

export function getMemberStatus(expiryDate: string): {
  status: "active" | "expired" | "expiring_soon";
  daysUntilExpiry: number;
} {
  const now = new Date();
  const expiry = new Date(expiryDate);
  const diffMs = expiry.getTime() - now.getTime();
  const daysUntilExpiry = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (daysUntilExpiry < 0) {
    return { status: "expired", daysUntilExpiry };
  } else if (daysUntilExpiry <= 3) {
    return { status: "expiring_soon", daysUntilExpiry };
  } else {
    return { status: "active", daysUntilExpiry };
  }
}

export function normalizeMember(row: any) {
  const expiryDate =
    row.expiryDate || row.ExpiryDate || row["Expiry Date"] || row["expiry_date"] || "";
  const { status, daysUntilExpiry } = getMemberStatus(expiryDate);
  return {
    membershipId:
      row.membershipId || row.MembershipID || row["Membership ID"] || row.membership_id || "",
    name: row.name || row.Name || row.NAME || "",
    phone: row.phone || row.Phone || row.PHONE || "",
    email: row.email || row.Email || row.EMAIL || "",
    package:
      row.package || row.Package || row.PACKAGE || row["Package Name"] || "",
    startDate:
      row.startDate || row.StartDate || row["Start Date"] || row.start_date || "",
    expiryDate,
    photoUrl: row.photoUrl || row.PhotoURL || row["Photo URL"] || "",
    status,
    daysUntilExpiry,
  };
}
