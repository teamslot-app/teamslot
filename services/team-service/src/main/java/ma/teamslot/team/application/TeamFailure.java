package ma.teamslot.team.application;

public class TeamFailure extends RuntimeException {
  public enum Reason { NOT_FOUND, FORBIDDEN, CONFLICT }
  private final Reason reason;

  public TeamFailure(Reason reason, String message) {
    super(message);
    this.reason = reason;
  }

  public Reason reason() { return reason; }
}
