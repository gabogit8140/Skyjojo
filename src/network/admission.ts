import { DisplayNameSchema } from '../engine/schemas';

export interface PendingPeer {
  peerId: string;
  clientId: string;
  displayName: string;
  requestedAt: number;
}

export interface ApprovedPeer {
  peerId: string;
  clientId?: string;
  playerId: string;
  displayName: string;
}

export type JoinDecision =
  | { status: 'pending'; entry: PendingPeer }
  | { status: 'already_approved'; entry: ApprovedPeer }
  | { status: 'rejected'; reason: string };

const RATE_WINDOW_MS = 1000;
const RATE_MAX_MESSAGES = 15;

/**
 * Host-side Role-Based Admission Controller (Waiting Room).
 * Enforces explicit host approval before any peer receives game state or can
 * submit gameplay intents.
 */
export class AdmissionController {
  private approved = new Map<string, ApprovedPeer>();
  private pending = new Map<string, PendingPeer>();
  private knownClientIds = new Set<string>();
  private knownDisplayNames = new Set<string>();
  private kickedPeers = new Set<string>();
  private kickedClientIds = new Set<string>();
  private rateCounters = new Map<string, { windowStart: number; count: number }>();
  private locked = false;
  private maxPlayers: number;

  constructor(maxPlayers = 8) {
    this.maxPlayers = maxPlayers;
  }

  /**
   * Seed previously registered members of an existing room so they are
   * auto-approved on reconnect without requiring manual host re-acceptance.
   */
  public preApproveMembers(
    memberNames: string[],
    memberIds: Array<{ clientId: string; displayName: string }> = [],
  ): void {
    for (const name of memberNames) {
      const clean = name.trim().toLowerCase();
      if (clean) this.knownDisplayNames.add(clean);
    }
    for (const m of memberIds) {
      if (m.clientId) this.knownClientIds.add(m.clientId);
      const clean = m.displayName.trim().toLowerCase();
      if (clean) this.knownDisplayNames.add(clean);
    }
  }

  public isLocked(): boolean {
    return this.locked;
  }

  public setLocked(locked: boolean): void {
    this.locked = locked;
  }

  public checkRateLimit(peerId: string, now = Date.now()): boolean {
    const entry = this.rateCounters.get(peerId);
    if (!entry || now - entry.windowStart >= RATE_WINDOW_MS) {
      this.rateCounters.set(peerId, { windowStart: now, count: 1 });
      return true;
    }
    entry.count += 1;
    return entry.count <= RATE_MAX_MESSAGES;
  }

  public handleJoinRequest(
    peerId: string,
    rawDisplayName: string,
    clientId: string,
    currentTotalPlayers: number,
  ): JoinDecision {
    if (this.kickedPeers.has(peerId) || this.kickedClientIds.has(clientId)) {
      return { status: 'rejected', reason: 'You were removed from this room by the host.' };
    }

    const existingApproved = this.approved.get(peerId);
    if (existingApproved) {
      return { status: 'already_approved', entry: existingApproved };
    }

    // Rebind approval seamlessly if the same clientId reconnects with a fresh peerId
    for (const [oldPeerId, entry] of this.approved.entries()) {
      if (entry.clientId && entry.clientId === clientId) {
        this.approved.delete(oldPeerId);
        const rebound: ApprovedPeer = { ...entry, peerId };
        this.approved.set(peerId, rebound);
        this.pending.delete(peerId);
        return { status: 'already_approved', entry: rebound };
      }
    }

    const parsedName = DisplayNameSchema.safeParse(rawDisplayName);
    if (!parsedName.success) {
      return { status: 'rejected', reason: 'Invalid player name.' };
    }

    // Auto-approve returning guests already registered in this saved room
    const normalizedName = parsedName.data.trim().toLowerCase();
    const isKnownMember =
      this.knownClientIds.has(clientId) || this.knownDisplayNames.has(normalizedName);
    if (isKnownMember && !this.kickedClientIds.has(clientId)) {
      const autoApproved: ApprovedPeer = {
        peerId,
        clientId,
        playerId: `p-${clientId.slice(0, 12)}`,
        displayName: parsedName.data,
      };
      this.approved.set(peerId, autoApproved);
      this.pending.delete(peerId);
      this.knownClientIds.add(clientId);
      this.knownDisplayNames.add(normalizedName);
      return { status: 'already_approved', entry: autoApproved };
    }

    if (this.locked) {
      return { status: 'rejected', reason: 'This room is locked by the host.' };
    }

    if (currentTotalPlayers >= this.maxPlayers) {
      return { status: 'rejected', reason: 'Room is full (max 8 players).' };
    }

    // Deduplicate pending requests from the same clientId so stale peerIds never pile up
    for (const [oldPeerId, pendingEntry] of this.pending.entries()) {
      if (pendingEntry.clientId === clientId && oldPeerId !== peerId) {
        this.pending.delete(oldPeerId);
      }
    }

    const entry: PendingPeer = {
      peerId,
      clientId,
      displayName: parsedName.data,
      requestedAt: Date.now(),
    };
    this.pending.set(peerId, entry);
    return { status: 'pending', entry };
  }

  public approvePeer(peerId: string, currentTotalPlayers?: number): ApprovedPeer | null {
    const pending = this.pending.get(peerId);
    if (!pending) return null;
    if (typeof currentTotalPlayers === 'number' && currentTotalPlayers >= this.maxPlayers) {
      return null;
    }
    this.pending.delete(peerId);
    const approved: ApprovedPeer = {
      peerId,
      clientId: pending.clientId,
      playerId: `p-${pending.clientId.slice(0, 12)}`,
      displayName: pending.displayName,
    };
    this.approved.set(peerId, approved);
    return approved;
  }

  public rejectPeer(peerId: string): boolean {
    return this.pending.delete(peerId);
  }

  public kickPeer(peerId: string): ApprovedPeer | null {
    const removed = this.approved.get(peerId) ?? null;
    const removedPending = this.pending.get(peerId) ?? null;
    this.approved.delete(peerId);
    this.pending.delete(peerId);
    this.kickedPeers.add(peerId);
    if (removed?.clientId) {
      this.kickedClientIds.add(removed.clientId);
      this.knownClientIds.delete(removed.clientId);
    }
    if (removed?.displayName) {
      this.knownDisplayNames.delete(removed.displayName.trim().toLowerCase());
    }
    if (removedPending?.clientId) {
      this.kickedClientIds.add(removedPending.clientId);
      this.knownClientIds.delete(removedPending.clientId);
    }
    return removed;
  }

  public handlePeerDisconnect(peerId: string): ApprovedPeer | null {
    this.pending.delete(peerId);
    this.rateCounters.delete(peerId);
    return this.approved.get(peerId) ?? null;
  }

  public isAuthorized(peerId: string): boolean {
    return this.approved.has(peerId) && !this.kickedPeers.has(peerId);
  }

  public getAuthorizedPlayerId(peerId: string): string | null {
    if (!this.isAuthorized(peerId)) return null;
    return this.approved.get(peerId)?.playerId ?? null;
  }

  public listPending(): PendingPeer[] {
    return Array.from(this.pending.values());
  }

  public listApproved(): ApprovedPeer[] {
    return Array.from(this.approved.values());
  }
}
