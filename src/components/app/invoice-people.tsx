import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { InvoiceParticipant } from "@/lib/invoice-people";
import { CustomerPicker } from "./customer-picker";

export function InvoicePeople({ partySize, participants, onPartySize, onParticipants }: {
  partySize: string;
  participants: InvoiceParticipant[];
  onPartySize: (value: string) => void;
  onParticipants: (value: InvoiceParticipant[]) => void;
}) {
  const update = (index: number, participant: InvoiceParticipant) =>
    onParticipants(participants.map((current, i) => i === index ? participant : current));

  return <section className="space-y-3 rounded-lg border p-3" aria-label="People">
    <h3 className="text-sm font-semibold">People <span className="font-normal text-muted-foreground">(optional)</span></h3>
    <div className="space-y-1">
      <label htmlFor="invoice-party-size" className="text-sm">Number of people</label>
      <Input id="invoice-party-size" type="number" min="1" max="50" step="1" className="w-28" value={partySize} onChange={(event) => onPartySize(event.target.value)} />
    </div>
    <div className="space-y-2">
      <div className="text-sm">Participants <span className="text-muted-foreground">({participants.length}/20)</span></div>
      {participants.map((participant, index) => <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" role="group" aria-label={`Participant ${index + 1}`}>
        <Input aria-label={`Participant ${index + 1} name`} placeholder="Type a name" value={participant.name}
          onChange={(event) => update(index, { name: event.target.value.toUpperCase(), customer_id: null })} />
        <CustomerPicker value={participant.customer_id ? participant.name : ""} allowAdd={false} allowEmpty={false} placeholder="Choose existing customer"
          onChange={() => {}}
          onSelectCustomer={(customer) => update(index, { name: customer.customer_name, customer_id: customer.id })} />
        <Button type="button" variant="ghost" size="icon" aria-label={`Remove participant ${index + 1}`} onClick={() => onParticipants(participants.filter((_, i) => i !== index))}><Trash2 className="h-4 w-4" /></Button>
      </div>)}
      <Button type="button" variant="outline" size="sm" disabled={participants.length >= 20}
        onClick={() => onParticipants([...participants, { customer_id: null, name: "" }])}><Plus /> Add participant</Button>
    </div>
  </section>;
}