# Paws&Found V2 local development API: PHP 8.3 under Apache, as in production
# (Dockerfile), plus the image extensions V2's upload pipeline needs.
#
# The repository is mounted at /app; only /app/api is served, at
# http://localhost:8080/pawsandfound/api, which is where Vite's proxy sends /api.
# Local development only (docker-compose.yml binds it to 127.0.0.1).
FROM php:8.3-apache

# gd needs its libraries at runtime as well as at build time, so the -dev
# packages stay installed (see the note in the production Dockerfile).
RUN apt-get update \
 && apt-get install -y --no-install-recommends libjpeg62-turbo-dev libpng-dev libwebp-dev \
 && docker-php-ext-configure gd --with-jpeg --with-webp \
 && docker-php-ext-install gd pdo_mysql exif \
 && a2enmod rewrite headers \
 && rm -rf /var/lib/apt/lists/*

RUN printf '%s\n' \
    'Alias /pawsandfound/api /app/api' \
    '<Directory /app/api>' \
    '  AllowOverride All' \
    '  Require all granted' \
    '</Directory>' > /etc/apache2/conf-enabled/paws-api.conf \
 && printf '%s\n' 'memory_limit=128M' 'max_execution_time=30' 'upload_max_filesize=8M' 'post_max_size=40M' \
    'opcache.revalidate_freq=0' > /usr/local/etc/php/conf.d/paws-dev.ini

WORKDIR /app
