package ma.teamslot.identity.application;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;

/**
 * Photo de profil : carré de 256 pixels, recadré au centre et ré-encodé en JPEG. Seuls les pixels sont gardés :
 * les métadonnées (EXIF, position GPS) et tout contenu caché dans le fichier disparaissent. Classe pure, sans Spring.
 */
public final class RecadragePhoto {

    static final int COTE = 256;
    /** Lus dans l'en-tête, avant de décoder : une petite image peut cacher 1 Go de pixels. */
    static final int COTE_MAXIMUM = 8000;
    static final long PIXELS_MAXIMUM = 40_000_000L;
    private static final Set<String> FORMATS = Set.of("jpeg", "png");

    static {
        // Pas de fichier temporaire : le conteneur a un système de fichiers en lecture seule.
        ImageIO.setUseCache(false);
    }

    private RecadragePhoto() {
    }

    public static byte[] recadrer(byte[] contenu) {
        BufferedImage source = lire(contenu);
        int cote = Math.min(source.getWidth(), source.getHeight());
        int x = (source.getWidth() - cote) / 2;
        int y = (source.getHeight() - cote) / 2;
        BufferedImage carre = new BufferedImage(COTE, COTE, BufferedImage.TYPE_INT_RGB);
        Graphics2D dessin = carre.createGraphics();
        try {
            // Fond blanc sous un PNG transparent : le JPEG n'a pas de transparence.
            dessin.setColor(Color.WHITE);
            dessin.fillRect(0, 0, COTE, COTE);
            dessin.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            dessin.drawImage(source, 0, 0, COTE, COTE, x, y, x + cote, y + cote, null);
        } finally {
            dessin.dispose();
        }
        ByteArrayOutputStream sortie = new ByteArrayOutputStream();
        try {
            if (!ImageIO.write(carre, "jpeg", sortie)) {
                throw new IllegalStateException("Aucun encodeur JPEG disponible.");
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return sortie.toByteArray();
    }

    private static BufferedImage lire(byte[] contenu) {
        try (ImageInputStream entree = ImageIO.createImageInputStream(new ByteArrayInputStream(contenu))) {
            Iterator<ImageReader> lecteurs = ImageIO.getImageReaders(entree);
            if (!lecteurs.hasNext()) {
                throw illisible();
            }
            ImageReader lecteur = lecteurs.next();
            try {
                if (!FORMATS.contains(lecteur.getFormatName().toLowerCase(Locale.ROOT))) {
                    throw new AuthErrors.InvalidProfile("La photo doit être au format JPEG ou PNG.");
                }
                lecteur.setInput(entree, true, true);
                int largeur = lecteur.getWidth(0);
                int hauteur = lecteur.getHeight(0);
                if (largeur > COTE_MAXIMUM || hauteur > COTE_MAXIMUM || (long) largeur * hauteur > PIXELS_MAXIMUM) {
                    throw new AuthErrors.InvalidProfile("La photo est trop grande (8000 pixels de côté au plus).");
                }
                return lecteur.read(0);
            } finally {
                lecteur.dispose();
            }
        } catch (IOException | IllegalArgumentException | IndexOutOfBoundsException e) {
            // Fichier abîmé ou volontairement mal formé : les lecteurs du JDK lèvent l'une de ces erreurs
            throw illisible();
        }
    }

    private static AuthErrors.InvalidProfile illisible() {
        return new AuthErrors.InvalidProfile("Cette photo est illisible. Choisis une image JPEG ou PNG.");
    }
}
