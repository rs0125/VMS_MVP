import { Skeleton, TextLine } from "@/components/skeleton";
import "./list-skeletons.css";

export function QueueRows({ actions = 3 }: { actions?: number }) {
  return [0, 1].map((i) => (
    <div key={i} className="card stack queue-visit queue-loading">
      <div className="row">
        <div className="row">
          <TextLine width={i ? 94 : 116} height={23} thickness={17} />
          <TextLine width={98} height={20} thickness={12} />
        </div>
        <Skeleton width={176} height={28} />
      </div>
      <TextLine width={i ? "72%" : "86%"} height={23} />
      {actions > 0 && (
        <div className="actions">
          {Array.from({ length: actions }, (_, key) => (
            <Skeleton key={key} width={key === 2 ? 112 : 92} height={44} />
          ))}
        </div>
      )}
    </div>
  ));
}

export function HistoryRows() {
  return (
    <>
      <div className="row history-summary">
        <Skeleton width={62} />
        <Skeleton width={134} height={44} />
      </div>
      <div className="history-list">
        <table>
          <thead>
            <tr>
              {[0, 1, 2, 3, 4].map((i) => (
                <th key={i}>
                  <TextLine height={21} width={76} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[0, 1, 2].map((i) => (
              <tr key={i}>
                <td>
                  <TextLine height={44} thickness={16} width={i === 1 ? 82 : 106} />
                </td>
                <td className="visit-ref">
                  <TextLine height={21} width={98} thickness={12} />
                </td>
                <td className="visit-arrival">
                  <TextLine height={21} width={126} thickness={12} />
                </td>
                <td className="visit-purpose">
                  <TextLine height={23} width={i === 1 ? 148 : 178} />
                </td>
                <td className="visit-outcome">
                  <Skeleton height={28} width={100} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function ActivityRows() {
  return [0, 1, 2, 3].map((i) => (
    <div key={i} className="event-row">
      <TextLine width={i === 0 ? "43%" : "77%"} height={23} />
      <TextLine width={146} height={20} thickness={12} />
    </div>
  ));
}

export function PassRow() {
  return (
    <div className="card stack pass-loading">
      <div>
        <div className="pass-name">
          <TextLine width={274} height={23} thickness={17} />
          <TextLine width={146} height={23} thickness={17} />
        </div>
        <TextLine width={226} height={25} />
        <TextLine width={218} height={20} thickness={12} />
      </div>
      <div className="actions">
        <Skeleton width={120} height={44} />
        <Skeleton width={132} height={44} />
      </div>
    </div>
  );
}

export function Members() {
  return (
    <div className="card team-list">
      <h2>
        <TextLine width={92} height={25} thickness={17} />
      </h2>
      {[0, 1, 2].map((i) => (
        <div className="person-loading" key={i}>
          <TextLine width={i === 1 ? 184 : 158} height={23} />
          <TextLine width={62} height={20} thickness={12} />
        </div>
      ))}
    </div>
  );
}
