from django.db import migrations, models

import apps.restaurants.models


class Migration(migrations.Migration):

    dependencies = [
        ("restaurants", "0007_menuitem_is_veg_restaurant_is_pure_veg"),
    ]

    operations = [
        migrations.AddField(
            model_name="restaurant",
            name="cover_image",
            field=models.ImageField(blank=True, upload_to=apps.restaurants.models.restaurant_cover_upload_path),
        ),
        migrations.AddField(
            model_name="restaurant",
            name="logo_image",
            field=models.ImageField(blank=True, upload_to=apps.restaurants.models.restaurant_logo_upload_path),
        ),
        migrations.AddField(
            model_name="menuitem",
            name="image",
            field=models.ImageField(blank=True, upload_to=apps.restaurants.models.menu_item_image_upload_path),
        ),
    ]
