struct Out {
    @builtin(position) clip: vec4<f32>,
    @location(0) pos: vec3<f32>,
    @location(1) at: vec2<f32>,
    @location(2) own: vec3<f32>, // force, fumée ou non, graine
}

// Les flocons tombent dans une boîte qui suit l'œil : autant de près que de loin, et toujours les mêmes.
const ROOM: f32 = 26.0;

// first : trois dés (flocon), ou le rang et la graine (fumée) ; corner : le coin du carré, puis un dé ; kind.x : fumée.
@vertex
fn vertex(@builtin(instance_index) instance: u32, @location(0) first: vec3<f32>, @location(1) corner: vec3<f32>, @location(2) kind: vec2<f32>) -> Out {
    var out: Out;
    let eye = view.world_position.xyz;
    let right = view.world_from_view[0].xyz;
    let up = view.world_from_view[1].xyz;
    let t = globals.time;
    let s = corner.z;
    var P: vec3<f32>;
    var size: f32;
    var force: f32;
    var shade = 0.0;
    if (kind.x < 0.5) {
        let gone = blown() * 0.8;
        let middle = eye - view.world_from_view[2].xyz * ROOM * 0.5;
        let turn = vec3(sin(t * (0.6 + s) + s * 40.0), 0.0, cos(t * (0.5 + s * 0.8) + s * 70.0)) * 0.35;
        let fall = first * ROOM + vec3(gone.x, (-0.75 - 0.6 * s) * t, gone.y) + turn;
        let place = fract((fall - middle) / ROOM) - 0.5;
        P = middle + place * ROOM;
        let away = distance(eye, P);
        let side = max(abs(place.x), max(abs(place.y), abs(place.z)));
        size = 0.022 + 0.026 * s + 0.0009 * away;
        // Ni contre l'œil, ni au bord de la boîte. Ils arrivent un par un.
        force = smoothstep(2.0, 4.5, away) * smoothstep(0.5, 0.4, side) * smoothstep(first.x, first.x + 0.12, sky.frost.z * 1.12) * 0.85;
    } else if (kind.x > 1.5) {
        // Une cheminée d'usine : la fumée monte, puis le vent la couche et l'emporte, de plus en plus large, jusqu'où elle salit.
        let m = mesh_functions::get_world_from_local(instance);
        let tag = mesh_functions::get_tag(instance);
        let far = f32(tag & 255u) / 8.0;
        let black = f32((tag >> 8u) & 255u) / 255.0;
        let home = fract(m[3].x * 0.137 + m[3].z * 0.291);
        let age = fract(t / 14.0 + first.x + home);
        let way = mix(sky.wind.xy, sky.last.xy, age);
        let gone = way * far * pow(age, 1.2) + vec2(-way.y, way.x) * (first.y - 0.5) * 0.36 * far * age;
        let up = 1.9 * (1.0 - exp(-age * 6.0)) - 1.0 * age;
        P = m[3].xyz + vec3(gone.x, up, gone.y);
        P += vec3(sin(t * 0.8 + s * 40.0 + age * 5.0), sin(t * 0.6 + s * 60.0) * 0.5, cos(t * 0.7 + s * 30.0 + age * 4.0)) * 0.14 * age;
        size = (0.2 + 1.35 * pow(age, 0.8)) * (0.75 + 0.5 * s);
        // On ne voit pas fumer ce que l'on n'a pas découvert.
        force = smoothstep(0.0, 0.03, age) * pow(1.0 - age, 1.25) * (0.5 + 0.3 * black) * (0.35 + 0.65 * smoothstep(6.0, 24.0, distance(eye, P))) * smoothstep(0.55, 0.95, veil_at(m[3].xz).y);
        shade = 0.35 + 0.65 * black;
    } else {
        let m = mesh_functions::get_world_from_local(instance);
        let home = fract(m[3].x * 0.137 + m[3].z * 0.291);
        let age = fract(t * 0.085 + first.x + home);
        let lean = pow(age, 1.5) * (0.6 + 0.4 * home);
        P = m[3].xyz + vec3(sky.wind.x * lean, age * 2.1, sky.wind.y * lean);
        P += vec3(sin(t * 0.9 + home * 40.0 + age * 5.0), 0.0, cos(t * 0.7 + home * 30.0 + age * 4.0)) * 0.09 * age;
        size = 0.13 + 0.42 * age;
        force = smoothstep(0.0, 0.05, age) * (1.0 - age) * 0.92 * smoothstep(0.1, 0.5, sky.frost.x);
    }
    P += (right * corner.x + up * corner.y) * size;
    out.pos = P;
    out.at = corner.xy;
    out.own = vec3(force, kind.x + shade * 0.9, s + first.x);
    out.clip = position_world_to_clip(P);
    return out;
}

@fragment
fn fragment(in: Out) -> @location(0) vec4<f32> {
    let r = length(in.at);
    if (in.own.y < 0.5) {
        return vec4(sky.sun_col.rgb * 0.3 + sky.top.rgb * 0.75, in.own.x * smoothstep(1.0, 0.25, r));
    }
    // Une bouffée : des bords déchirés, et le côté du soleil plus clair.
    let n = noise0(in.at * 0.09 + in.own.z * 7.3).r;
    let works = in.own.y > 1.5;
    let soft = select(smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9), smoothstep(0.98, 0.5, r + (n - 0.5) * 0.75), works);
    let lift = dot(normalize(vec3(in.at, 1.1)), normalize((view.view_from_world * vec4(sky.sun.xyz, 0.0)).xyz)) * 0.5 + 0.5;
    // Celle d'un toit est claire ; celle d'une usine, d'autant plus sombre qu'elle salit.
    let ink = mix(vec3(0.47, 0.44, 0.43), vec3(0.17, 0.15, 0.14), clamp((in.own.y - 2.0) / 0.9, 0.0, 1.0));
    let c = ink * (sky.top.rgb * 0.85 + sky.sun_col.rgb * (0.12 + select(0.24, 0.5, works) * lift));
    // Rien ne doit rester au bord, sinon l'on devine le carré.
    return vec4(hazed(c, in.pos), in.own.x * soft * smoothstep(1.0, 0.78, r));
}
