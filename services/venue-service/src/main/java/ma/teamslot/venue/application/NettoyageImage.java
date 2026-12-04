package ma.teamslot.venue.application;

import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Arrays;
import java.util.Iterator;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import ma.teamslot.venue.domain.TypeFichier;

/**
 * SCRUM-144 : ré-encode une image pour effacer toutes ses métadonnées (EXIF, dont la position GPS
 * de la prise de vue). L'image ré-encodée ne garde que ses pixels.
 *
 * <p>JPEG et WebP ressortent en JPEG (ImageIO ne sait pas écrire le WebP), PNG ressort en PNG.
 * Le WebP est lu grâce au module TwelveMonkeys imageio-webp.
 */
public final class NettoyageImage {

  /** Au-delà, l'image est refusée avant d'être décodée (une petite image peut cacher 1 Go de pixels). */
  static final int COTE_MAXIMUM = 8000;

  static final long PIXELS_MAXIMUM = 40_000_000L;

  static {
    // Pas de fichier temporaire sur le disque : le conteneur a un système de fichiers en lecture seule.
    ImageIO.setUseCache(false);
  }

  private NettoyageImage() {}

  /** Le contenu est un tableau : equals, hashCode et toString comparent ses octets, pas sa référence. */
  public record ImageNettoyee(byte[] contenu, TypeFichier type) {

    @Override
    public boolean equals(Object autre) {
      return autre instanceof ImageNettoyee image
          && type == image.type
          && Arrays.equals(contenu, image.contenu);
    }

    @Override
    public int hashCode() {
      return 31 * Arrays.hashCode(contenu) + type.hashCode();
    }

    @Override
    public String toString() {
      return "ImageNettoyee[type=" + type + ", taille=" + contenu.length + " octets]";
    }
  }

  public static ImageNettoyee nettoyer(byte[] contenu, TypeFichier type) {
    if (!type.estImage()) {
      throw new IllegalArgumentException("Seules les images sont ré-encodées.");
    }
    BufferedImage image = lire(contenu);
    TypeFichier sortie = type == TypeFichier.PNG ? TypeFichier.PNG : TypeFichier.JPEG;
    BufferedImage aEcrire = sortie == TypeFichier.JPEG ? enRgb(image) : image;
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    try {
      if (!ImageIO.write(aEcrire, sortie == TypeFichier.PNG ? "png" : "jpeg", out)) {
        throw new IllegalStateException("Aucun encodeur " + sortie + " disponible.");
      }
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
    return new ImageNettoyee(out.toByteArray(), sortie);
  }

  private static BufferedImage lire(byte[] contenu) {
    try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(contenu))) {
      Iterator<ImageReader> lecteurs = ImageIO.getImageReaders(in);
      if (!lecteurs.hasNext()) {
        throw new InvalidRequestException("Image illisible.");
      }
      ImageReader lecteur = lecteurs.next();
      try {
        lecteur.setInput(in, true, true);
        int largeur = lecteur.getWidth(0);
        int hauteur = lecteur.getHeight(0);
        // Dimensions lues dans l'en-tête, avant de décoder : protège la mémoire du service.
        if (largeur <= 0
            || hauteur <= 0
            || largeur > COTE_MAXIMUM
            || hauteur > COTE_MAXIMUM
            || (long) largeur * hauteur > PIXELS_MAXIMUM) {
          throw new InvalidRequestException("Image trop grande (8000 pixels de côté au maximum).");
        }
        return lecteur.read(0);
      } finally {
        lecteur.dispose();
      }
    } catch (IOException e) {
      throw new InvalidRequestException("Image illisible.");
    }
  }

  /** Le JPEG n'a pas de transparence : on dessine l'image sur un fond blanc. */
  private static BufferedImage enRgb(BufferedImage image) {
    if (image.getType() == BufferedImage.TYPE_INT_RGB) {
      return image;
    }
    BufferedImage rgb =
        new BufferedImage(image.getWidth(), image.getHeight(), BufferedImage.TYPE_INT_RGB);
    Graphics2D g = rgb.createGraphics();
    try {
      g.setColor(java.awt.Color.WHITE);
      g.fillRect(0, 0, image.getWidth(), image.getHeight());
      g.drawImage(image, 0, 0, null);
    } finally {
      g.dispose();
    }
    return rgb;
  }
}
