# Paws&Found — one container serving the built site and the PHP API from one
# origin, exactly as XAMPP does locally.
#
# Same origin is not a convenience here. It is why there is no CORS to
# configure, why the session cookie is first-party, and why nothing had to
# change in the application to deploy it. The only difference from the local
# Apache is that this one listens on the port the platform gives it.
#
# MySQL is a separate service. Nothing in this image knows its address — that
# arrives as environment variables and is read by api/config.php.

# ---------------------------------------------------------------- build stage
FROM node:22-bookworm-slim AS build

WORKDIR /build

# Dependencies first, so a change to the source does not re-download them.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Not `npm run build`: that one targets the local /pawsandfound/ sub-path. This
# builds for a domain root, which is where a deployed copy lives.
RUN npm run build:deploy


# ------------------------------------------------------------- runtime stage
FROM php:8.3-apache

# pdo_mysql, plus gd and exif for V2's upload pipeline (api/photos.php): every
# photograph is decoded, turned upright from its EXIF orientation, and written
# out again as a new WebP, which is what removes GPS and camera metadata.
#
# gd was here once in V1 and was removed, for two reasons that no longer both
# hold. Nothing called it then; api/photos.php does now. And installing it with
# --auto-remove stripped libpng16 and libjpeg62-turbo back out, so the
# extension failed to load on every request. The libraries are therefore
# installed as packages and KEPT (no --auto-remove), and the build fails below
# unless gd loads with JPEG, PNG and WebP support.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libjpeg62-turbo-dev libpng-dev libwebp-dev \
    && docker-php-ext-configure gd --with-jpeg --with-webp \
    && docker-php-ext-install -j"$(nproc)" pdo_mysql gd exif \
    && rm -rf /var/lib/apt/lists/* \
    && php -r 'foreach (["JPEG Support", "PNG Support", "WebP Support"] as $k) { if (!gd_info()[$k]) { fwrite(STDERR, "gd lacks $k"); exit(1); } } if (!function_exists("exif_read_data")) { exit(1); }'

# mod_rewrite serves the SPA fallback and the API's front controller.
# mod_headers sets the cache policy in public/.htaccess.
#
# The MPM lines look redundant — the base image enables mpm_prefork and nothing
# here adds another. They are here because a deploy failed with
#
#     AH00534: apache2: Configuration error: More than one MPM loaded.
#
# and Apache will not start at all in that state, so the container crash-loops
# and the platform answers 502. Whatever put a second one there, saying plainly
# which one this image wants costs nothing and removes a whole class of
# "it works on my machine".
RUN a2dismod -f mpm_event mpm_worker 2>/dev/null || true     && a2enmod mpm_prefork rewrite headers     && test "$(ls /etc/apache2/mods-enabled/ | grep -c 'mpm_.*\.load')" = "1"

# Fail the BUILD, not the deploy, if the configuration is ever wrong again.
RUN apache2ctl configtest 2>&1 | tail -2 \
    && test "$(apache2ctl -M 2>/dev/null | grep -c 'mpm_.*_module')" = "1" \
    && apache2ctl -M 2>/dev/null | grep 'mpm_.*_module'

# .htaccess is ignored unless Apache is told to read it, and both of this
# application's rewrite rules live in .htaccess files. Without this the site
# returns 404 on every deep link and every API call — which looks like a
# broken application rather than a missing directive.
# FollowSymLinks matters: api/uploads becomes a symlink into the persistent
# volume, and without it Apache answers 403 for everything served through it.
RUN printf '%s\n' \
    '<Directory /var/www/html>' \
    '    Options FollowSymLinks' \
    '    AllowOverride All' \
    '    Require all granted' \
    '</Directory>' \
    > /etc/apache2/conf-available/pawsandfound.conf \
    && a2enconf pawsandfound

# Production error handling: never display, always log. A PHP warning printed
# into a JSON response breaks the JSON and puts file paths on somebody's screen.
RUN mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && printf '%s\n' \
       'upload_max_filesize = 8M' \
       'post_max_size = 32M' \
       'expose_php = Off' \
       > "$PHP_INI_DIR/conf.d/pawsandfound.ini"

WORKDIR /var/www/html

# The built site at the root, the API beneath it.
COPY --from=build /build/dist/ ./
COPY api/ ./api/

# The seeded demonstration photographs ship with the frontend, not in uploads,
# so api/visual.php reads them from src/assets/ (beside api/) for the visual
# comparison and image embeddings. Without them every seed report has no
# photograph on the server. They are already public in the built site.
COPY src/assets/pet-* ./src/assets/

# public/.htaccess is written for the local deployment, which lives at
# /pawsandfound/. At a domain root the base is /. These two disagreeing is the
# single most likely way a first deployment fails, and the symptom is a blank
# page with 404s on /assets/ — so it is corrected here rather than left to
# somebody to remember.
RUN sed -i 's#RewriteBase /pawsandfound/#RewriteBase /#' .htaccess \
    && grep -q 'RewriteBase /$' .htaccess

# ONE persistent volume, mounted at /var/lib/pawsandfound, holding both:
#
#     /var/lib/pawsandfound/
#     |-- uploads/           served through a symlink at api/uploads
#     |-- private-uploads/   NOT served: unpublished and pending-revision
#     |                      photographs (V2 Phase 1), handed out only by
#     |                      api/reports/{id}/photo-file after an access check
#     `-- sessions/          outside the document root, 0700
#
# api/uploads becomes a SYMLINK rather than a mount point. The application
# still writes to __DIR__ . '/uploads' and knows nothing about any of this,
# which is the point: no report or photo logic changes in order to deploy it.
#
# The .htaccess that stops an uploaded file being executed is copied out first,
# because the directory holding it is about to become a link into a volume that
# is empty on a first deploy. The entrypoint puts it back.
RUN cp api/uploads/.htaccess api/uploads.htaccess.bak \
    && rm -rf api/uploads \
    && ln -s /var/lib/pawsandfound/uploads api/uploads \
    && mkdir -p /var/lib/pawsandfound/uploads /var/lib/pawsandfound/sessions \
    && chown -R www-data:www-data /var/www/html /var/lib/pawsandfound \
    && chmod 700 /var/lib/pawsandfound/sessions

ENV PERSIST_ROOT=/var/lib/pawsandfound
ENV SESSION_SAVE_PATH=/var/lib/pawsandfound/sessions

COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

ENV APP_ENV=production

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["apache2-foreground"]
