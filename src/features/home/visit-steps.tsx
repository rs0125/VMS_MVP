import { Check, Minus } from "lucide-react";
import { stages, type Outcome } from "./sample";

type Props = {
  current: number;
  outcome: Outcome;
  onSelect: (step: number) => void;
};

export function VisitSteps({ current, outcome, onSelect }: Props) {
  return (
    <ol className="visit-steps" aria-label="Sample visit steps">
      {stages.map((label, index) => {
        const skipped = outcome !== "checked_out" && (index === 3 || index === 4);
        const complete = index < current && !skipped;
        return (
          <li key={label} className={complete ? "complete" : undefined}>
            <button
              type="button"
              disabled={skipped}
              aria-label={label}
              aria-current={index === current ? "step" : undefined}
              onClick={() => onSelect(index)}
            >
              <span className="step-marker" aria-hidden="true">
                {skipped ? (
                  <Minus size={16} />
                ) : complete ? (
                  <Check size={16} strokeWidth={2.3} />
                ) : (
                  index + 1
                )}
              </span>
              <span>
                {index === 0 ? (
                  <>
                    <span className="gate-prefix">Gate </span>setup
                  </>
                ) : (
                  label
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
