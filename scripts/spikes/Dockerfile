# Closest local stand-in for Johnny's PHP: 8.3, OPcache on, JIT buffer 0, 128M.
FROM php:8.3-cli
RUN docker-php-ext-install pdo_mysql opcache
RUN printf 'opcache.enable=1\nopcache.enable_cli=1\nopcache.jit_buffer_size=0\nmemory_limit=128M\nmax_execution_time=30\n' > /usr/local/etc/php/conf.d/spike.ini
