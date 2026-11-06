"""
Pins down MariaDB's error 1207 on the gated spatial query: which versions, which
plan, and which change removes it. Prints a table; runs in throwaway containers.
"""
import os
import re
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
PHP = r"""<?php
$pdo = new PDO('mysql:host='.getenv('DB_HOST').';port=3306;dbname=spike;charset=utf8mb4','root','x',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$qs=$pdo->query('SELECT id,species,report_type,day,lon,lat FROM spike_report ORDER BY id')->fetchAll();
mt_srand(120); $sample=[]; foreach(array_rand($qs,120) as $i){$sample[]=$qs[$i];}
$sql="SELECT r.id FROM spike_report r WHERE r.species=? AND r.report_type=? AND r.day BETWEEN ? AND ? AND MBRContains(ST_GeomFromText(?),r.pt) AND ST_Distance_Sphere(r.pt,ST_GeomFromText(?))<=15000";
$args=function($q){$other=$q['report_type']==='lost'?'found':'lost';$dy=15000/111320;$dx=$dy/max(0.2,cos(deg2rad((float)$q['lat'])));$x=(float)$q['lon'];$y=(float)$q['lat'];$box=sprintf('POLYGON((%F %F,%F %F,%F %F,%F %F,%F %F))',$x-$dx,$y-$dy,$x+$dx,$y-$dy,$x+$dx,$y+$dy,$x-$dx,$y+$dy,$x-$dx,$y-$dy);$from=$q['report_type']==='lost'?(int)$q['day']:(int)$q['day']-14;return [$q['species'],$other,$from,$from+14,$box,sprintf('POINT(%s %s)',$q['lon'],$q['lat'])];};
$run=function($label,$sql2,$tx=false) use($pdo,$sample,$args){$st=$pdo->prepare($sql2);$ok=$fail=0;$first=null;$plans=[];$ex=$pdo->prepare('EXPLAIN '.$sql2);
 foreach($sample as $q){$a=$args($q);try{if($tx)$pdo->beginTransaction();$st->execute($a);$st->fetchAll();if($tx)$pdo->commit();$ok++;$failed=false;}catch(Throwable $e){if($tx&&$pdo->inTransaction())$pdo->rollBack();$fail++;$first=$first??$e->getMessage();$failed=true;}
  $ex->execute($a);$p=$ex->fetch();$ex->closeCursor();$key=($p['type']??'').'/'.($p['key']??'').'/'.(str_contains($p['Extra']??'','Rowid-ordered')?'rowid':'').(str_contains($p['Extra']??'','filter')?'filter':'').($failed?' FAILED':' ok');$plans[$key]=($plans[$key]??0)+1;}
 echo str_pad($label,34)," ok=$ok fail=$fail ",json_encode($plans)," ",substr((string)$first,0,70),"\n";};
echo $pdo->query('SELECT VERSION()')->fetchColumn(), PHP_EOL;
$run('autocommit',$sql);
$run('transaction',$sql,true);
try{$pdo->exec("SET SESSION optimizer_switch='rowid_filter=off'");$run('autocommit, rowid_filter=off',$sql);$pdo->exec("SET SESSION optimizer_switch='rowid_filter=on'");}catch(Throwable $e){echo 'rowid_filter option: ',$e->getMessage(),"\n";}
$run('autocommit, IGNORE INDEX (pt)',str_replace('spike_report r WHERE','spike_report r IGNORE INDEX (pt) WHERE',$sql));
"""


def sh(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', **kw)


with open(os.path.join(HERE, 'repro_all.php'), 'w', encoding='utf-8') as f:
    f.write(PHP)
sh(['docker', 'network', 'create', 'paws-spike'])
for image in sys.argv[1:]:
    client = 'mariadb' if image.startswith('mariadb') else 'mysql'
    col = 'pt POINT NOT NULL' if image.startswith('mariadb') else 'pt POINT NOT NULL SRID 0'
    name = 'paws-repro-' + re.sub(r'\W+', '-', image)
    sh(['docker', 'rm', '-f', name])
    sh(['docker', 'run', '-d', '--name', name, '--network', 'paws-spike', '-e', 'MYSQL_ROOT_PASSWORD=x', image])
    for _ in range(90):
        if sh(['docker', 'exec', name, client, '-uroot', '-px', '-e', 'SELECT 1']).returncode == 0:
            break
        time.sleep(2)
    with open(os.path.join(HERE, 'build', 'reports.sql'), encoding='utf-8') as f:
        rows = f.read()
    ddl = ('CREATE DATABASE spike; USE spike; CREATE TABLE spike_report (id INT PRIMARY KEY, species VARCHAR(10) NOT NULL, '
           'report_type VARCHAR(10) NOT NULL, day INT NOT NULL, lon DECIMAL(10,7) NOT NULL, lat DECIMAL(10,7) NOT NULL, '
           f'{col}, SPATIAL INDEX(pt), KEY(species, report_type, day)) ENGINE=InnoDB;\n')
    done = sh(['docker', 'exec', '-i', name, client, '-uroot', '-px'], input=ddl + rows + '\nANALYZE TABLE spike_report;\n')
    if done.returncode:
        print(image, 'LOAD FAILED', done.stderr[:200])
    out = sh(['docker', 'run', '--rm', '--network', 'paws-spike', '-e', f'DB_HOST={name}', '-v', f'{HERE}:/spike:ro',
              'paws-spike-php:8.3', 'php', '/spike/repro_all.php'])
    print(out.stdout[-1800:] + out.stderr[-300:], flush=True)
    sh(['docker', 'rm', '-f', name])
