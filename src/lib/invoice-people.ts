import type { AppRole } from "./roles";

export type InvoiceParticipant = { customer_id: string | null; name: string };

export function canExpandParticipants(roles: AppRole[]) {
  return roles.some((role) => ["admin", "finance", "director"].includes(role));
}

export function invoicePeopleError(partySize: string, participants: InvoiceParticipant[]): string | null {
  const size = Number(partySize);
  if (!partySize.trim() || !Number.isInteger(size) || size < 1 || size > 50)
    return "Number of people must be a whole number from 1 to 50";
  if (participants.length > 20) return "An invoice can have at most 20 participants";
  if (participants.some((participant) => !participant.name.trim()))
    return "Enter a name or choose a customer for every participant";
  return null;
}

/** Group data is sent once, on the first line, without changing payment allocation. */
export function invoicePeoplePayload(partySize: string, participants: InvoiceParticipant[]) {
  return {
    party_size: Number(partySize),
    participants: participants.map((participant) => ({
      customer_id: participant.customer_id,
      name: participant.name.trim().toUpperCase(),
    })),
  };
}