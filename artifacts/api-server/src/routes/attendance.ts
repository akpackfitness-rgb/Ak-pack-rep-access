import { Router, type IRouter } from "express";
import { randomUUID } from "crypto";
import { sheetsGet, sheetsPost, getMemberStatus, normalizeMember } from "../lib/sheets.js";

const router: IRouter = Router();

router.post("/attendance", async (req, res) => {
  try {
    const { membershipId, type } = req.body;

    if (!membershipId || !type) {
      res.status(400).json({ error: "membershipId and type are required" });
      return;
    }

    const member = await sheetsGet({ action: "getMemberById", membershipId });

    if (!member || member.error || !member["Client Name"]) {
      res.status(404).json({ error: "Member not found" });
      return;
    }

    const normalized = normalizeMember(member);
    const timestamp = new Date().toISOString();
    const id = randomUUID();

    const logEntry = {
      id,
      membershipId: normalized.membershipId,
      memberName: normalized.name,
      package: normalized.package,
      type,
      timestamp,
      status: normalized.status,
      daysUntilExpiry: normalized.daysUntilExpiry,
    };

    // Try to log to Apps Script, but don't fail if it doesn't support it
    try {
      await sheetsPost({ action: "logAttendance" }, logEntry);
    } catch (logErr) {
      console.warn("Attendance logging to sheet failed (non-critical):", logErr);
    }

    res.json(logEntry);
  } catch (err) {
    console.error("Error logging attendance:", err);
    res.status(500).json({ error: "Failed to log attendance" });
  }
});

router.get("/attendance", async (req, res) => {
  try {
    const limit = req.query.limit ? parseInt(String(req.query.limit)) : 50;
    const data = await sheetsGet({ action: "getAttendance" });

    if (!Array.isArray(data)) {
      res.json([]);
      return;
    }

    // Map the Apps Script attendance columns
    const logs = data.slice(0, limit).map((row: any) => {
      const membershipId = String(row["Membership ID"] || row.membershipId || "");
      const memberName = row["Client name"] || row["Client Name"] || row.memberName || "";
      const hasCheckIn = !!(row["Check In Time"] && row["Check In Time"].toString().trim());
      const hasCheckOut = !!(row["Check Out Time"] && row["Check Out Time"].toString().trim());
      const sheetStatus = (row["Status"] || "").toLowerCase();

      // Determine type from the row
      let type: "entry" | "exit" = "entry";
      if (sheetStatus === "exit only" || (!hasCheckIn && hasCheckOut)) {
        type = "exit";
      }

      // Use Date + Check In/Out Time for timestamp
      let timestamp = new Date().toISOString();
      try {
        const dateStr = row["Date"] || "";
        const timeStr = hasCheckIn ? row["Check In Time"] : row["Check Out Time"];
        if (dateStr && timeStr) {
          // Both are JS Date strings from Apps Script — just use them
          const d = new Date(dateStr);
          const t = new Date(timeStr);
          if (!isNaN(d.getTime()) && !isNaN(t.getTime())) {
            d.setHours(t.getHours(), t.getMinutes(), t.getSeconds());
            timestamp = d.toISOString();
          }
        } else if (dateStr) {
          const d = new Date(dateStr);
          if (!isNaN(d.getTime())) timestamp = d.toISOString();
        }
      } catch {}

      return {
        id: row.id || row.ID || `${membershipId}-${timestamp}`,
        membershipId,
        memberName,
        package: row["Package Details"] || row.package || "",
        type,
        timestamp,
        status: "active" as const,
        daysUntilExpiry: 0,
      };
    });

    res.json(logs);
  } catch (err) {
    console.error("Error fetching attendance:", err);
    res.status(500).json({ error: "Failed to fetch attendance" });
  }
});

export default router;
