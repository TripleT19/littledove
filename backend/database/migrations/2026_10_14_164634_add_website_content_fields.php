<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        /* ── HOSTELS ─────────────────────────────────────────── */
        Schema::table('hostels', function (Blueprint $t) {
            $t->string('slug')->unique()->nullable()->after('name');
            $t->string('tagline', 255)->nullable()->after('slug');
            $t->text('description')->nullable()->after('tagline');
            $t->longText('long_description')->nullable()->after('description');
            $t->string('hero_image')->nullable()->after('long_description');
            $t->json('amenities')->nullable()->after('hero_image');
            $t->json('included_items')->nullable()->after('amenities');
            $t->json('house_rules')->nullable()->after('included_items');
            $t->json('nearby_places')->nullable()->after('house_rules');
            $t->string('meta_title', 255)->nullable()->after('nearby_places');
            $t->text('meta_description')->nullable()->after('meta_title');
            $t->boolean('is_featured')->default(false)->after('meta_description');
            $t->unsignedSmallInteger('sort_order')->default(0)->after('is_featured');
        });

        Schema::create('hostel_images', function (Blueprint $t) {
            $t->id();
            $t->foreignId('hostel_id')->constrained()->cascadeOnDelete();
            $t->string('path');
            $t->string('caption', 255)->nullable();
            $t->unsignedSmallInteger('sort_order')->default(0);
            $t->boolean('is_cover')->default(false);
            $t->timestamps();
            $t->index(['hostel_id', 'sort_order']);
        });

        /* ── OUTLETS (restaurants / cafés) ────────────────────── */
        Schema::table('outlets', function (Blueprint $t) {
            $t->string('slug')->unique()->nullable()->after('name');
            $t->string('tagline', 255)->nullable()->after('slug');
            $t->text('description')->nullable()->after('tagline');
            $t->longText('long_description')->nullable()->after('description');
            $t->string('hero_image')->nullable()->after('long_description');
            $t->json('gallery')->nullable()->after('hero_image');
            $t->json('opening_hours')->nullable()->after('gallery');
            $t->json('features')->nullable()->after('opening_hours');
            $t->string('phone', 30)->nullable()->after('features');
            $t->string('email', 255)->nullable()->after('phone');
            $t->string('map_embed_url')->nullable()->after('email');
            $t->string('meta_title', 255)->nullable()->after('map_embed_url');
            $t->text('meta_description')->nullable()->after('meta_title');
            $t->boolean('is_published')->default(true)->after('meta_description');
        });

        /* ── MENU CATEGORIES ─────────────────────────────────── */
        Schema::create('menu_categories', function (Blueprint $t) {
            $t->id();
            $t->foreignId('outlet_id')->constrained()->cascadeOnDelete();
            $t->string('name');
            $t->text('description')->nullable();
            $t->unsignedSmallInteger('sort_order')->default(0);
            $t->boolean('is_visible')->default(true);
            $t->timestamps();
            $t->index(['outlet_id', 'sort_order']);
        });

        /* ── MENU ITEMS — add website fields ─────────────────── */
        Schema::table('menu_items', function (Blueprint $t) {
            $t->foreignId('menu_category_id')
              ->nullable()
              ->after('outlet_id')
              ->constrained('menu_categories')
              ->nullOnDelete();
            $t->text('description')->nullable()->after('menu_category_id');
            $t->string('image')->nullable()->after('description');
            $t->boolean('is_featured')->default(false)->after('image');
            $t->unsignedSmallInteger('sort_order')->default(0)->after('is_featured');
        });

        /* ── TESTIMONIALS ────────────────────────────────────── */
        Schema::create('testimonials', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('role', 120)->nullable();
            $t->text('quote');
            $t->string('avatar_url')->nullable();
            $t->boolean('is_published')->default(false);
            $t->unsignedSmallInteger('sort_order')->default(0);
            $t->timestamps();
        });

        /* ── SITE SETTINGS (key/value CMS) ───────────────────── */
        Schema::create('site_settings', function (Blueprint $t) {
            $t->id();
            $t->string('key')->unique();
            $t->longText('value')->nullable();
            $t->string('type', 20)->default('text'); // text | html | json | image
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::table('menu_items', function (Blueprint $t) {
            $t->dropConstrainedForeignId('menu_category_id');
            $t->dropColumn(['description', 'image', 'is_featured', 'sort_order']);
        });
        Schema::dropIfExists('menu_categories');

        Schema::dropIfExists('hostel_images');
        Schema::table('hostels', function (Blueprint $t) {
            $t->dropColumn([
                'slug', 'tagline', 'description', 'long_description', 'hero_image',
                'amenities', 'included_items', 'house_rules', 'nearby_places',
                'meta_title', 'meta_description', 'is_featured', 'sort_order',
            ]);
        });

        Schema::table('outlets', function (Blueprint $t) {
            $t->dropColumn([
                'slug', 'tagline', 'description', 'long_description', 'hero_image',
                'gallery', 'opening_hours', 'features', 'phone', 'email',
                'map_embed_url', 'meta_title', 'meta_description', 'is_published',
            ]);
        });

        Schema::dropIfExists('testimonials');
        Schema::dropIfExists('site_settings');
    }
};