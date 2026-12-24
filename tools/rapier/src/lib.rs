//! Rapier 2D behind bp's scene scripts, so both engines run the same scenes.
//! The script format is written down in `scenes/script.blood`.
use rapier2d::parry::shape::{Polyline, PolylineFlags, SharedShape};
use rapier2d::prelude::*;

pub struct Side {
    pub world: PhysicsWorld,
    pub bodies: Vec<RigidBodyHandle>,
}

/// How many numbers the operation at the start of `o` takes.
fn length(o: &[f32]) -> usize {
    match o[0] as u32 {
        1 => 9,
        2 => 8,
        3 | 4 | 8 => 10,
        7 => 11,
        9 => 8,
        10 => 14,
        11 => 3,
        5 => 6 + 2 * o[2] as usize,
        6 => 5 + 2 * o[3] as usize,
        op => panic!("unknown operation {op}"),
    }
}

fn points(xs: &[f32]) -> Vec<Vector> {
    xs.chunks_exact(2).map(|p| Vector::new(p[0], p[1])).collect()
}

impl Side {
    pub fn load(ops: &[f32], sleep: bool) -> Side {
        let mut list = Vec::new();
        let mut i = 0;
        while i < ops.len() {
            let n = length(&ops[i..]);
            list.push(&ops[i..i + n]);
            i += n;
        }
        let mut groups = vec![0u32; list.iter().filter(|o| o[0] == 1.0).count()];
        for o in list.iter().filter(|o| o[0] == 11.0) {
            groups[o[1] as usize] = o[2] as u32;
        }
        let mut world = PhysicsWorld::new();
        world.gravity = Vector::new(0.0, -10.0);
        let mut bodies: Vec<RigidBodyHandle> = Vec::new();
        for o in list {
            if o[0] == 1.0 {
                let kind = match o[1] as u32 {
                    0 => RigidBodyBuilder::fixed(),
                    1 => RigidBodyBuilder::kinematic_velocity_based(),
                    _ => RigidBodyBuilder::dynamic(),
                };
                bodies.push(world.insert_body(
                    kind.translation(Vector::new(o[2], o[3]))
                        .rotation(o[4])
                        .linvel(Vector::new(o[5], o[6]))
                        .angvel(o[7])
                        // bp sweeps every fast body against what is fixed; `bullet` adds the moving ones.
                        // In Rapier one switch turns both on.
                        .ccd_enabled(o[8] != 0.0)
                        .can_sleep(sleep),
                ));
                continue;
            }
            if o[0] == 11.0 {
                continue;
            }
            let who = o[1] as usize;
            let a = bodies[who];
            if o[0] < 7.0 {
                let n = o.len();
                let shape = match o[0] as u32 {
                    2 => ColliderBuilder::ball(o[4]).translation(Vector::new(o[2], o[3])),
                    3 => ColliderBuilder::capsule_from_endpoints(Vector::new(o[2], o[3]), Vector::new(o[4], o[5]), o[6]),
                    4 => ColliderBuilder::cuboid(o[2], o[3]).translation(Vector::new(o[4], o[5])).rotation(o[6]),
                    5 => ColliderBuilder::convex_hull(&points(&o[3..n - 3])).expect("a convex polygon"),
                    _ => {
                        // bp's ground is solid on the right of its points, Rapier's on the left.
                        let mut p = points(&o[4..n - 1]);
                        if o[2] != 0.0 {
                            p.push(p[0]);
                        }
                        p.reverse();
                        ColliderBuilder::new(SharedShape::new(Polyline::with_flags(p, None, PolylineFlags::ORIENTED)))
                    }
                };
                let shape = if o[0] == 6.0 { shape.friction(o[n - 1]) } else { shape.density(o[n - 3]).friction(o[n - 2]).restitution(o[n - 1]) };
                let shape = shape.restitution_combine_rule(CoefficientCombineRule::Max);
                let shape = if groups[who] != 0 {
                    let own = Group::from_bits_truncate(1 << groups[who]);
                    shape.collision_groups(InteractionGroups::new(own, !own, InteractionTestMode::And))
                } else {
                    shape
                };
                world.insert_collider(shape, Some(a));
                continue;
            }
            let b = bodies[o[2] as usize];
            let at = Vector::new(o[3], o[4]);
            let own = |h: RigidBodyHandle, p: Vector| world.bodies[h].position().inverse_transform_point(p);
            let joint: GenericJoint = match o[0] as u32 {
                7 => {
                    let mut j = RevoluteJointBuilder::new().local_anchor1(own(a, at)).local_anchor2(own(b, at)).contacts_enabled(false);
                    if o[5] != 0.0 {
                        j = j.limits([o[6], o[7]]);
                    }
                    if o[8] != 0.0 {
                        j = j.motor_velocity(o[9], 1.0e6).motor_max_force(o[10]);
                    }
                    j.build().into()
                }
                9 => RopeJointBuilder::new(o[7]).local_anchor1(own(a, at)).local_anchor2(own(b, Vector::new(o[5], o[6]))).contacts_enabled(false).build().into(),
                10 => {
                    let axis = Vector::new(o[5], o[6]);
                    let omega = 2.0 * std::f32::consts::PI * o[7];
                    let mut j = GenericJointBuilder::new(JointAxesMask::LIN_Y)
                        .local_axis1(world.bodies[a].rotation().inverse() * axis)
                        .local_axis2(world.bodies[b].rotation().inverse() * axis)
                        .local_anchor1(own(a, at))
                        .local_anchor2(own(b, at))
                        .contacts_enabled(false)
                        .motor_position(JointAxis::LinX, 0.0, omega * omega, 2.0 * o[8] * omega)
                        .limits(JointAxis::LinX, [o[9], o[10]]);
                    if o[11] != 0.0 {
                        j = j.motor_velocity(JointAxis::AngX, o[12], 1.0e6).motor_max_force(JointAxis::AngX, o[13]);
                    }
                    j.build()
                }
                op => panic!("operation {op} has no Rapier side"),
            };
            world.insert_impulse_joint(a, b, joint);
        }
        Side { world, bodies }
    }

    pub fn touching(&self) -> usize {
        self.world.contact_pairs().filter(|p| p.has_any_active_contact()).count()
    }
}

/// The browser's side: one world at a time, read out as x, y, angle for each body.
#[cfg(target_arch = "wasm32")]
mod page {
    use super::Side;
    static mut SIDE: Option<Side> = None;
    static mut POSES: Vec<f32> = Vec::new();

    #[unsafe(no_mangle)]
    pub extern "C" fn rapier_room(n: usize) -> *mut f32 {
        Box::leak(vec![0f32; n].into_boxed_slice()).as_mut_ptr()
    }
    #[unsafe(no_mangle)]
    #[allow(static_mut_refs)]
    pub unsafe extern "C" fn rapier_load(ops: *mut f32, n: usize, sleep: bool) -> usize {
        unsafe {
            let ops = Box::from_raw(std::ptr::slice_from_raw_parts_mut(ops, n));
            let side = Side::load(&ops, sleep);
            POSES = vec![0.0; side.bodies.len() * 3];
            let count = side.bodies.len();
            SIDE = Some(side);
            count
        }
    }
    #[unsafe(no_mangle)]
    #[allow(static_mut_refs)]
    pub unsafe extern "C" fn rapier_step() {
        unsafe { SIDE.as_mut().unwrap().world.step() }
    }
    #[unsafe(no_mangle)]
    #[allow(static_mut_refs)]
    pub unsafe extern "C" fn rapier_poses() -> *const f32 {
        unsafe {
            let side = SIDE.as_ref().unwrap();
            for (k, b) in side.bodies.iter().enumerate() {
                let b = &side.world.bodies[*b];
                POSES[k * 3] = b.translation().x;
                POSES[k * 3 + 1] = b.translation().y;
                POSES[k * 3 + 2] = b.rotation().angle();
            }
            POSES.as_ptr()
        }
    }
}
