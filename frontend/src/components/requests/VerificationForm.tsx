import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label, Select, Textarea } from '@/components/ui/input';

export function VerificationForm({
  entityLabel,
  statuses = ['verified', 'rejected'],
  isPending,
  onSubmit,
}: {
  entityLabel: string;
  statuses?: string[];
  isPending: boolean;
  onSubmit: (payload: { status: string; notes?: string }) => void;
}) {
  const [status, setStatus] = useState(statuses[0] ?? 'verified');
  const [notes, setNotes] = useState('');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ status, notes: notes.trim() || undefined });
      }}
      className="space-y-4"
    >
      <div>
        <Label htmlFor="verif-status">Verification Decision for {entityLabel}</Label>
        <Select id="verif-status" value={status} onChange={(e) => setStatus(e.target.value)}>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="verif-notes">Reviewer Notes (Audit Logged)</Label>
        <Textarea
          id="verif-notes"
          placeholder="Document license/clinical verification check or rejection rationale..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? 'Recording decision...' : 'Submit Verification Decision'}
      </Button>
    </form>
  );
}
