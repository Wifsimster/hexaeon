#!/bin/sh
# Tourne dans le vrai jeu tous les plans de la bande-annonce, images dans captures/. Cinq minutes, 6 Go.
# Puis : cargo test --release -p hexaeon sons -- --ignored ; python tools/film/montage.py bande.mp4
cd "$(dirname "$0")/../.." || exit 1
cargo build -q --release -p hexaeon || exit 1

# Des réglages à part : ceux de la personne, et ses parties, ne bougent pas.
home="$PWD/target/film/reglages"
command -v cygpath > /dev/null && home="$(cygpath -w "$home")"
export APPDATA="$home" LOCALAPPDATA="$home"

# joue <Easy|Hard> <île> "<scénario>" : l'ordinateur joue pour tout le monde, à cette force. Une grande paix, ou la guerre.
joue() {
    rm -rf target/film/reglages && mkdir -p target/film/reglages/Hexaeon
    echo "{\"language\":\"Fr\",\"updates\":false,\"guide\":false,\"bars\":\"Picked\",\"volume\":0,\"hush\":false,\"edges\":false,
        \"confine\":\"Never\",\"size\":\"Small\",\"players\":2,\"levels\":[\"$1\",\"$1\",\"$1\"],\"wealth\":\"High\",\"fog\":\"Clear\",
        \"fast\":true,\"details\":{\"smooth\":\"Msaa\"}}" > target/film/reglages/Hexaeon/settings.json
    RUST_LOG=warn,wgpu_hal=off timeout 300 target/release/hexaeon.exe --demo \
        --script "fenetre 1920,1080; attend 3; partie $2; $3"
}

# Un travelling sur le même village, une époque à la fois : chaque plan reprend où le précédent s'arrête.
ages="saute 560; cache; epoque 1; camera -0.5,0.5,13,-34,35; attend 2.5"
for n in 1 2 3 4 5 6; do
    way=$(awk -v n=$n 'BEGIN { for (k = n - 1; k <= n; k++) printf "-0.5,0.5,%.2f,%d,%.1f,", 13 - k * .45, -34 + k * 8, 35 - k * .8 }')
    ages="$ages; epoque $n; camera ${way}0.93; film ep$n 1.3"
done
joue Easy ILE35 "$ages"
joue Easy ILE35 "saute 560; cache; camera 6,4,62,-10,36; attend 1; camera 6,4,62,-10,36,2,2,44,8,34,4; film ile 4"
joue Easy ILE11 "saute 506; cache; camera 3,2,7.5,40,30; attend 1; camera 3,2,7.5,40,30,1,0,6.5,10,27,4; film vieb 4"
for one in prairie:ILE11 foret:ILE57 marais:ILE26 montagne:ILE32 volcan:ILE22; do
    joue Easy "${one#*:}" "saute 560; cache; camera 0,0,13,-28,34; attend 1.2; camera 0,0,13,-28,34,0,0,11,-12,31,2; film t-${one%:*} 1.6"
done
joue Hard ILE8 "saute 74; cache; cherche chasse; camera -0.3,-0.4,6.8,0,30; attend 0.2; camera -0.3,-0.4,6.8,0,30,-2.6,-0.8,6.2,4,28,2; film chasse 2.2"
joue Easy ILE55 "saute 610; cache; epoque 3; attend 1; saute 58; cherche caravane; camera 0,0,5.5,35,28; attend 0.8; camera 0,0,5.5,35,28,0,0,5,20,25,3.5; film car3 3.5"
# Le même cadre, de l'automne à l'hiver.
year="camera 0,0,13,10,33,0,0,11.5,20,31,4"
joue Easy ILE11 "saute 640; cache; $year; attend 1.5; $year; film ete 4; saute 110; $year; attend 2; $year; film hiver 4"
joue Easy ILE51 "saute 200; cache; cherche bombes; camera 5,-2,19,-15,32; attend 1.5; camera 5,-2,19,-15,32,6,-3,14,5,28,5; film feu 5"
joue Hard ILE11 "saute 415; cache; cherche bataille 18; camera 0,0,11,-20,33; attend 0.4; camera 0,0,11,-20,33,-3,0.5,8,5,28,4; film bata 4"
joue Hard ILE57 "saute 415; cache; cherche bataille 18; camera 0,-1,10,-32,33; attend 0.4; camera 0,-1,10,-32,33,0,-0.8,7.5,-14,29,3; film batb 3"
joue Easy ILE35 "saute 560; molette 2; attend 2; film ui 2.2"
joue Easy ILE35 "saute 560; molette -1; attend 4.5; clique 5,3.5; attend 1.5; film frise 3"
joue Easy ILE32 "saute 560; cache; epoque 6; camera 0,0,12,40,30; attend 4; camera 0,0,12,40,28,0,0,17,5,24,9; film etoile 9"
