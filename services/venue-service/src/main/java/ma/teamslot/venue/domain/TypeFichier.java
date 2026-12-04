package ma.teamslot.venue.domain;

import java.util.Optional;

/**
 * SCRUM-144 : type réel d'un fichier, lu dans ses premiers octets (sa « signature »).
 * On ne croit jamais le nom du fichier ni le Content-Type envoyé par le navigateur :
 * un exécutable renommé en photo.jpg n'a pas la signature d'un JPEG.
 */
public enum TypeFichier {
  JPEG("image/jpeg", "jpg"),
  PNG("image/png", "png"),
  WEBP("image/webp", "webp"),
  PDF("application/pdf", "pdf");

  private static final byte[] SIGNATURE_JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};
  private static final byte[] SIGNATURE_PNG = {
    (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A
  };
  private static final byte[] SIGNATURE_PDF = {'%', 'P', 'D', 'F', '-'};
  private static final byte[] RIFF = {'R', 'I', 'F', 'F'};
  private static final byte[] WEBP_MARQUE = {'W', 'E', 'B', 'P'};

  private final String contentType;
  private final String extension;

  TypeFichier(String contentType, String extension) {
    this.contentType = contentType;
    this.extension = extension;
  }

  public String contentType() {
    return contentType;
  }

  public String extension() {
    return extension;
  }

  public boolean estImage() {
    return this != PDF;
  }

  /** Le type reconnu, ou vide si les premiers octets ne correspondent à aucun format accepté. */
  public static Optional<TypeFichier> detecter(byte[] contenu) {
    if (contenu == null) {
      return Optional.empty();
    }
    if (commencePar(contenu, 0, SIGNATURE_JPEG)) {
      return Optional.of(JPEG);
    }
    if (commencePar(contenu, 0, SIGNATURE_PNG)) {
      return Optional.of(PNG);
    }
    if (commencePar(contenu, 0, SIGNATURE_PDF)) {
      return Optional.of(PDF);
    }
    // WebP : « RIFF », 4 octets de taille, puis « WEBP »
    if (commencePar(contenu, 0, RIFF) && commencePar(contenu, 8, WEBP_MARQUE)) {
      return Optional.of(WEBP);
    }
    return Optional.empty();
  }

  private static boolean commencePar(byte[] contenu, int debut, byte[] signature) {
    if (contenu.length < debut + signature.length) {
      return false;
    }
    for (int i = 0; i < signature.length; i++) {
      if (contenu[debut + i] != signature[i]) {
        return false;
      }
    }
    return true;
  }
}
