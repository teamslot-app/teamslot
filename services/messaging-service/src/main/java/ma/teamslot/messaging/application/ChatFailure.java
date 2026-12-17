package ma.teamslot.messaging.application;

public class ChatFailure extends RuntimeException {
  public enum Reason { BAD_REQUEST, FORBIDDEN, NOT_FOUND, CONFLICT, RATE_LIMIT }
  private final Reason reason;
  public ChatFailure(Reason reason,String detail) { super(detail); this.reason=reason; }
  public Reason reason() { return reason; }
}
