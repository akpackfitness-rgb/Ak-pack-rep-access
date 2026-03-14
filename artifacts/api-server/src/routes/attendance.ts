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

    const member = await sheetsGet({ action: "getMember", membershipId });

    if (!member || member.error || (!member.name && !member.Name)) {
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

    await sheetsPost({ action: "logAttendance" }, logEntry);

    res.json(logEntry);
  } catch (err) {
    console.error("Error logging attendance:", err);
    res.status(500).json({ error: "Failed to log attendance" });
  }
});

router.get("/attendance", async (req, res) => {
  try {
    const limit = req.query.limit ? String(Number(req.query.limit)) : "50";
    const data = await sheetsGet({ action: "getAttendance", limit });

    if (!Array.isArray(data)) {
      res.json([]);
      return;
    }

    const logs = data.map((row: any) => ({
      id: row.id || row.ID || "",
      membershipId: row.membershipId || row.MembershipID || row["Membership ID"] || "",
      memberName: row.memberName || row.MemberName || row["Member Name"] || "",
      package: row.package || row.Package || "",
      type: (row.type || row.Type || "entry").toLowerCase() as "entry" | "exit",
      timestamp: row.timestamp || row.Timestamp || "",
      status: (row.status || row.Status || "active") as "active" | "expired" | "expiring_soon",
      daysUntilExpiry: Number(row.daysUntilExpiry ?? row.DaysUntilExpiry ?? 0),
    }));

    res.json(logs);
  } catch (err) {
    console.error("Error fetching attendance:", err);
    res.status(500).json({ error: "Failed to fetch attendance" });
  }
});

export default router;
