# Local stand-in for a Plesk-style shared host, for testing the Phase 0.5 kit only.
# Apache + PHP 8.3 with the extensions the kit checks. ALLOW_OPTIONS=0 makes
# .htaccess `Options` lines fail with a 500, as Plesk's AllowOverride can.
FROM php:8.3-apache
RUN apt-get update && apt-get install -y --no-install-recommends libjpeg62-turbo-dev libpng-dev libwebp-dev libfreetype6-dev \
 && docker-php-ext-configure gd --with-jpeg --with-webp \
 && docker-php-ext-install gd pdo_mysql exif \
 && a2enmod rewrite headers \
 && rm -rf /var/lib/apt/lists/*
ARG ALLOW_OVERRIDE="All"
RUN printf '<Directory /var/www/html>\n  AllowOverride %s\n  Require all granted\n</Directory>\n' "$ALLOW_OVERRIDE" > /etc/apache2/conf-enabled/p05.conf \
 && printf 'memory_limit=128M\nmax_execution_time=30\nupload_max_filesize=50M\npost_max_size=50M\n' > /usr/local/etc/php/conf.d/p05.ini \
 && chown www-data:www-data /var/www
